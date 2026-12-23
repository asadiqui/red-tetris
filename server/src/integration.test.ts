import { afterEach, describe, expect, it } from "vitest";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join as joinPath } from "node:path";
import {
  io as createClient,
  type Socket as ClientSocket,
} from "socket.io-client";
import type {
  Ack,
  BonusClientToServerEvents,
  BonusGameRoundData,
  BonusRoomJoinData,
  BonusServerToClientEvents,
  LinesClearedData,
  PieceRequestData,
  PlayerEliminatedPayload,
  Spectrum,
  SpectrumUpdateData,
  TopOutData,
} from "@red-tetris/shared";
import { createGameServer } from "./index.js";
import { JsonScoreStore } from "./bonus/score-store.js";

type TestClient = ClientSocket<BonusServerToClientEvents, BonusClientToServerEvents>;

function listen<K extends keyof BonusServerToClientEvents>(
  socket: TestClient,
  event: K,
) {
  return new Promise<Parameters<BonusServerToClientEvents[K]>[0]>(
    (resolve, reject) => {
      const timer = setTimeout(
        () => reject(new Error(`Timed out waiting for ${String(event)}`)),
        2_000,
      );
      const listener = (payload: Parameters<BonusServerToClientEvents[K]>[0]) => {
        clearTimeout(timer);
        resolve(payload);
      };
      socket.once(event, listener as never);
    },
  );
}

function watchEvent<K extends keyof BonusServerToClientEvents>(
  socket: TestClient,
  event: K,
) {
  let received = false;
  const listener = () => {
    received = true;
  };
  socket.on(event, listener as never);
  return {
    wait(timeoutMs = 50) {
      return new Promise<boolean>((resolve) =>
        setTimeout(() => {
          socket.off(event, listener as never);
          resolve(received);
        }, timeoutMs),
      );
    },
  };
}

function acknowledge<TData>(
  send: (complete: (result: Ack<TData>) => void) => void,
) {
  return new Promise<Ack<TData>>((resolve) => send(resolve));
}

function dataOf<TData>(result: Ack<TData>): TData {
  if (!result.ok) throw new Error(result.error.message);
  return result.data;
}

function connect(url: string) {
  const socket = createClient(url, {
    autoConnect: false,
    forceNew: true,
  }) as TestClient;
  return new Promise<TestClient>((resolve, reject) => {
    socket.once("connect", () => resolve(socket));
    socket.once("connect_error", reject);
    socket.connect();
  });
}

const join = (
  socket: TestClient,
  requestId: string,
  room: string,
  playerName: string,
) =>
  acknowledge<BonusRoomJoinData>((complete) =>
    socket.emit("room:join", { requestId, room, playerName }, complete),
  );

const start = (socket: TestClient, requestId: string) =>
  acknowledge<BonusGameRoundData>((complete) =>
    socket.emit("game:start", { requestId }, complete),
  );

const requestPieces = (
  socket: TestClient,
  roundId: string,
  fromIndex: number,
  count: number,
) =>
  acknowledge<PieceRequestData>((complete) =>
    socket.emit("piece:request", { roundId, fromIndex, count }, complete),
  );

const spectrum = (
  socket: TestClient,
  requestId: string,
  roundId: string,
  heights: Spectrum,
) =>
  acknowledge<SpectrumUpdateData>((complete) =>
    socket.emit(
      "spectrum:update",
      { requestId, roundId, sequence: 1, heights },
      complete,
    ),
  );

const clearLines = (
  socket: TestClient,
  requestId: string,
  eventId: string,
  roundId: string,
  count: 1 | 2,
) =>
  acknowledge<LinesClearedData>((complete) =>
    socket.emit(
      "game:linesCleared",
      { requestId, eventId, roundId, count },
      complete,
    ),
  );

const topOut = (
  socket: TestClient,
  requestId: string,
  eventId: string,
  roundId: string,
) =>
  acknowledge<TopOutData>((complete) =>
    socket.emit("player:topOut", { requestId, eventId, roundId }, complete),
  );

describe("frozen protocol integration fixtures", () => {
  let clients: TestClient[] = [];
  let currentServer: ReturnType<typeof createGameServer> | undefined;
  let scoreDirectory: string | undefined;
  let activeScoreStore: JsonScoreStore | undefined;

  afterEach(async () => {
    clients.splice(0).forEach((client) => client.disconnect());
    if (currentServer) {
      const server = currentServer;
      currentServer = undefined;
      await new Promise<void>((resolve) => server.io.close(() => resolve()));
    }
    await activeScoreStore?.flush();
    if (scoreDirectory) {
      const directory = scoreDirectory;
      scoreDirectory = undefined;
      await rm(directory, { recursive: true, force: true });
    }
  });

  async function setup() {
    scoreDirectory = await mkdtemp(joinPath(tmpdir(), "red-tetris-integration-scores-"));
    let playerNumber = 0;
    let roundNumber = 0;
    const sequence = ["O", "I", "J", "L", "S", "T", "Z"] as const;
    let pieceNumber = 0;
    activeScoreStore = new JsonScoreStore(joinPath(scoreDirectory, "scores.json"));
    currentServer = createGameServer(
      () => `fixture-player-${++playerNumber}`,
      () => `fixture-round-${++roundNumber}`,
      () => sequence[pieceNumber++ % sequence.length],
      undefined,
      activeScoreStore,
    );
    await new Promise<void>((resolve, reject) => {
      currentServer!.httpServer.once("error", reject);
      currentServer!.httpServer.listen(0, "127.0.0.1", resolve);
    });
    const address = currentServer.httpServer.address();
    if (!address || typeof address === "string")
      throw new Error("Expected TCP listener");
    const url = `http://127.0.0.1:${address.port}`;
    const client = async () => {
      const socket = await connect(url);
      clients.push(socket);
      return socket;
    };
    return { client };
  }

  it("runs isolated multiplayer, host migration, late-join, pieces, spectrum, penalties, and elimination", async () => {
    const { client } = await setup();
    const alice = await client();
    const bob = await client();
    const charlie = await client();
    const dana = await client();

    const aliceHost = listen(alice, "room:hostChanged");
    const aliceJoin = await join(alice, "join-alice", "duo", "Alice");
    expect(aliceJoin).toMatchObject({
      ok: true,
      data: { player: { host: true }, phase: "waiting" },
    });
    expect(await aliceHost).toMatchObject({ playerName: "Alice" });

    const blueJoin = await join(dana, "join-dana", "blue", "Dana");
    expect(blueJoin).toMatchObject({
      ok: true,
      data: { room: "blue", phase: "waiting" },
    });
    const blueReceivedRedJoin = watchEvent(dana, "room:playerJoined");
    const bobJoined = listen(alice, "room:playerJoined");
    const bobJoin = await join(bob, "join-bob", "duo", "Bob");
    const charlieJoin = await join(charlie, "join-charlie", "duo", "Charlie");
    const bobData = dataOf(bobJoin);
    const charlieData = dataOf(charlieJoin);
    expect(bobJoin).toMatchObject({
      ok: true,
      data: { player: { host: false } },
    });
    expect(await bobJoined).toMatchObject({ player: { playerName: "Bob" } });

    const redStartedForBob = listen(bob, "game:started");
    const redStartedForCharlie = listen(charlie, "game:started");
    const redStart = await start(alice, "start-duo");
    expect(redStart).toMatchObject({
      ok: true,
      data: { roundId: "fixture-round-1" },
    });
    const redRound: BonusGameRoundData = dataOf(redStart);
    expect(await redStartedForBob).toEqual({
      roundId: redRound.roundId,
      players: redRound.players,
      mode: 'classic',
    });
    expect(await redStartedForCharlie).toEqual({
      roundId: redRound.roundId,
      players: redRound.players,
      mode: 'classic',
    });
    expect(await blueReceivedRedJoin.wait()).toBe(false);

    const late = await client();
    expect(await join(late, "join-late-red", "duo", "Late")).toMatchObject({
      ok: false,
      error: { code: "ROOM_LOCKED" },
    });
    expect(await join(late, "join-late-blue", "blue", "Late")).toMatchObject({
      ok: true,
    });

    const firstPieces = await requestPieces(alice, redRound.roundId, 0, 2);
    const laterPieces = await requestPieces(bob, redRound.roundId, 0, 2);
    expect(firstPieces).toEqual(laterPieces);
    expect(firstPieces).toMatchObject({
      ok: true,
      data: {
        pieces: [
          { index: 0, type: "O", origin: { x: 3, y: 0 }, rotation: 0 },
          { index: 1, type: "I", origin: { x: 3, y: 0 }, rotation: 0 },
        ],
      },
    });

    const charlieSawSpectrum = listen(charlie, "spectrum:updated");
    const blueSawSpectrum = watchEvent(dana, "spectrum:updated");
    expect(
      await spectrum(
        bob,
        "spectrum-bob-1",
        redRound.roundId,
        [0, 1, 2, 3, 4, 5, 4, 3, 2, 1],
      ),
    ).toMatchObject({ ok: true });
    expect(await charlieSawSpectrum).toMatchObject({
      playerName: "Bob",
      heights: [0, 1, 2, 3, 4, 5, 4, 3, 2, 1],
    });
    expect(await blueSawSpectrum.wait()).toBe(false);

    const noPenaltyOnOneLine = watchEvent(charlie, "penalty:received");
    expect(
      await clearLines(
        bob,
        "clear-one",
        "clear-event-one",
        redRound.roundId,
        1,
      ),
    ).toEqual({ ok: true, data: { penaltyCount: 0, scoreAwarded: 100, totalScore: 100 } });
    expect(await noPenaltyOnOneLine.wait()).toBe(false);
    const penaltyForCharlie = listen(charlie, "penalty:received");
    const blueSawPenalty = watchEvent(dana, "penalty:received");
    expect(
      await clearLines(
        bob,
        "clear-two",
        "clear-event-two",
        redRound.roundId,
        2,
      ),
    ).toEqual({ ok: true, data: { penaltyCount: 1, scoreAwarded: 300, totalScore: 400 } });
    expect(await penaltyForCharlie).toEqual({
      roundId: redRound.roundId,
      fromPlayerId: bobData.player.playerId,
      count: 1,
      indestructible: true,
    });
    expect(await blueSawPenalty.wait()).toBe(false);

    const playerLeftForBob = listen(bob, "room:playerLeft");
    const hostChangedForBob = listen(bob, "room:hostChanged");
    alice.disconnect();
    expect(await playerLeftForBob).toMatchObject({
      playerName: "Alice",
      reason: "disconnect",
    });
    expect(await hostChangedForBob).toMatchObject({ playerName: "Bob" });
    const refreshedAlice = await client();
    expect(
      await join(refreshedAlice, "refresh-join-duo", "duo", "Alice"),
    ).toMatchObject({
      ok: false,
      error: { code: "ROOM_LOCKED" },
    });

    const eliminatedForBob = listen(bob, "player:eliminated");
    const overForBob = listen(bob, "game:over");
    expect(
      await topOut(
        charlie,
        "topout-charlie",
        "topout-event-charlie",
        redRound.roundId,
      ),
    ).toMatchObject({ ok: true });
    expect(await eliminatedForBob).toMatchObject<PlayerEliminatedPayload>({
      roundId: redRound.roundId,
      playerId: charlieData.player.playerId,
      playerName: "Charlie",
      reason: "top_out",
    });
    expect(await overForBob).toMatchObject({
      reason: "last_player",
      winner: { playerId: bobData.player.playerId },
    });
    expect(
      await join(refreshedAlice, "refresh-after-over", "duo", "Alice"),
    ).toMatchObject({
      ok: true,
      data: { phase: "over", player: { playerName: "Alice" } },
    });
  });

  it("runs the solo start, top-out, and restart fixture", async () => {
    const { client } = await setup();
    const solo = await client();
    await expect(
      join(solo, "solo-join", "solo", "Alice"),
    ).resolves.toMatchObject({
      ok: true,
    });
    const startedNotification = listen(solo, "game:started");
    const started = await start(solo, "solo-start");
    expect(started).toMatchObject({
      ok: true,
      data: { roundId: "fixture-round-1" },
    });
    const startedData = dataOf(started);
    expect(await startedNotification).toEqual(startedData);

    const firstPiece = await requestPieces(solo, startedData.roundId, 0, 1);
    expect(firstPiece).toMatchObject({
      ok: true,
      data: { pieces: [{ index: 0, type: "O" }] },
    });
    const gameOver = listen(solo, "game:over");
    expect(
      await topOut(
        solo,
        "solo-topout",
        "solo-topout-event",
        startedData.roundId,
      ),
    ).toMatchObject({ ok: true });
    expect(await gameOver).toEqual({
      roundId: startedData.roundId,
      reason: "solo_top_out",
      winner: null,
    });

    const restartedNotification = listen(solo, "game:restarted");
    const restarted = await acknowledge<BonusGameRoundData>((complete) =>
      solo.emit("game:restart", { requestId: "solo-restart" }, complete),
    );
    expect(restarted).toMatchObject({
      ok: true,
      data: { roundId: "fixture-round-2" },
    });
    const restartedData = dataOf(restarted);
    expect(await restartedNotification).toEqual(restartedData);
    expect(restartedData.roundId).not.toBe(startedData.roundId);
  });
});

describe("createGameServer default score storage", () => {
  let currentServer: ReturnType<typeof createGameServer> | undefined;
  let client: TestClient | undefined;
  let directory: string | undefined;

  afterEach(async () => {
    client?.disconnect();
    client = undefined;
    if (currentServer) {
      const server = currentServer;
      currentServer = undefined;
      await new Promise<void>((resolve) => server.io.close(() => resolve()));
    }
    if (directory) {
      const currentDirectory = directory;
      directory = undefined;
      await rm(currentDirectory, { recursive: true, force: true });
    }
  });

  it("keeps the embeddable server factory in memory by default", async () => {
    directory = await mkdtemp(joinPath(tmpdir(), "red-tetris-default-store-"));
    const configuredScorePath = joinPath(directory, "scores.json");
    const previousScorePath = process.env.RED_TETRIS_SCORE_FILE;
    process.env.RED_TETRIS_SCORE_FILE = configuredScorePath;

    try {
      currentServer = createGameServer(
        () => "default-store-player",
        () => "default-store-round",
      );
      await new Promise<void>((resolve, reject) => {
        currentServer!.httpServer.once("error", reject);
        currentServer!.httpServer.listen(0, "127.0.0.1", resolve);
      });
      const address = currentServer.httpServer.address();
      if (!address || typeof address === "string")
        throw new Error("Expected TCP listener");
      client = await connect(`http://127.0.0.1:${address.port}`);
      expect(await join(client, "default-store-join", "default-store", "Alice")).toMatchObject({ ok: true });
      const over = listen(client, "game:over");
      const started = await start(client, "default-store-start");
      const roundId = dataOf(started).roundId;
      expect(await topOut(client, "default-store-topout", "default-store-topout-event", roundId)).toMatchObject({ ok: true });
      await expect(over).resolves.toMatchObject({ roundId, reason: "solo_top_out" });
      await expect(readFile(configuredScorePath, "utf8")).rejects.toMatchObject({ code: "ENOENT" });
    } finally {
      if (previousScorePath === undefined) delete process.env.RED_TETRIS_SCORE_FILE;
      else process.env.RED_TETRIS_SCORE_FILE = previousScorePath;
    }
  });
});
