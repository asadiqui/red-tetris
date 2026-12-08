const path = require('path')

module.exports = {
  entry: './src/client/index.js',
  output: {
    path: path.join(__dirname, 'build'),
    filename: 'bundle.js',
    publicPath: '/',
  },
  module: {
    rules: [{
      test: /\.js$/,
      exclude: /node_modules/,
      use: {
        loader: 'babel-loader',
        options: {
          configFile: false,
          babelrc: false,
          presets: [
            ['@babel/preset-env', { targets: 'defaults' }],
            ['@babel/preset-react', { runtime: 'automatic' }],
          ],
        },
      },
    }],
  },
  devServer: {
    static: { directory: __dirname },
    historyApiFallback: true,
    hot: true,
    host: '0.0.0.0',
    port: 8080,
  },
}
