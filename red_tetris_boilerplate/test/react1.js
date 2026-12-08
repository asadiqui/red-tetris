import chai from 'chai'
import { render } from '@testing-library/react'
import { Tetris } from '../src/client/components/test'

chai.should()

describe('Fake react test', function(){
  it('works', function(){
    const { container } = render(<Tetris/>)
    container.querySelectorAll('div').length.should.equal(1)
  })
})
