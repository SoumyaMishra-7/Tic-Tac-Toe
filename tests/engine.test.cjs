const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../engine.js');
test('valid move advances exactly one turn; invalid moves never mutate state', () => {
  const s = E.fresh(); const x = E.play(s,4,'X');
  assert.equal(x.turn,'O'); assert.equal(x.board[4],'X'); assert.equal(s.board[4],'');
  assert.equal(E.play(x,0,'X'),null); assert.equal(E.play(x,4),null); assert.equal(E.play(x,-1),null); assert.equal(E.play(x,3.5),null);
});
test('replay validates terminal state and rejects duplicates, out-of-range moves and moves after a win', () => {
  const s=E.replay([0,3,1,4,2]); assert.deepEqual(s.result,{winner:'X',line:[0,1,2]});
  for(const m of [[0,0],[0,9],[0,3,1,4,2,8],['0']])assert.equal(E.replay(m),null);
  assert.equal(E.replay([0,1,2,4,3,5,7,6,8]).result.winner,'draw');
});
test('medium AI always takes an immediate win and blocks immediate threats', () => {
  assert.equal(E.chooseMove(E.replay([0,3,1,4]).board,'X','medium',()=>.99),2);
  assert.equal(E.chooseMove(E.replay([0,3,1]).board,'O','medium',()=>.99),2);
});
for(const ai of ['X','O']) {
  test('Hard AI as '+ai+' cannot lose against any possible human response', () => {
    let endpoints=0;
    function walk(s) {
      if(s.result) { assert.notEqual(s.result.winner,E.other(ai)); endpoints++; return; }
      if(s.turn===ai) {
        const copy=s.board.slice(); const move=E.chooseMove(s.board,ai,'hard');
        assert.deepEqual(s.board,copy); assert.ok(E.legal(s.board).includes(move)); walk(E.play(s,move));
      } else for(const i of E.legal(s.board))walk(E.play(s,i));
    }
    walk(E.fresh()); assert.ok(endpoints>50);
  });
}
test('Hard AI vs Hard AI always draws',()=>{
  let s=E.fresh(); while(!s.result)s=E.play(s,E.chooseMove(s.board,s.turn,'hard'));
  assert.equal(s.result.winner,'draw');
});
