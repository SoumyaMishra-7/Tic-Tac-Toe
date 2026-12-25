/* Tic-tac-toe: pure, dependency-free game rules and search engine. */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.TicTacToe = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const LINES = [[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];
  const ORDER = [4,0,2,6,8,1,3,5,7];
  const other = mark => mark === 'X' ? 'O' : 'X';
  function result(board) {
    for (const line of LINES) {
      const [a,b,c] = line;
      if (board[a] && board[a] === board[b] && board[a] === board[c])
        return { winner: board[a], line: [...line] };
    }
    return board.every(Boolean) ? {winner: 'draw', line: []} : null;
  }
  const legal = board => ORDER.filter(i => !board[i]);
  function fresh() { return {board: Array(9).fill(''), moves: [], turn: 'X', result: null}; }
  function play(state, index, mark = state.turn) {
    if (state.result || mark !== state.turn || !Number.isInteger(index) || index < 0 || index > 8 || state.board[index]) return null;
    const board = state.board.slice(); board[index] = mark;
    return {board, moves: [...state.moves, index], turn: other(mark), result: result(board)};
  }
  function replay(moves) {
    if (!Array.isArray(moves) || moves.length > 9) return null;
    let state = fresh();
    for (const i of moves) { state = play(state, i); if (!state) return null; }
    return state;
  }
  // Full-depth minimax, with alpha-beta pruning. Score rewards quicker wins and delays forced losses.
  function minimax(board, turn, ai, depth, alpha, beta) {
    const end = result(board);
    if (end) return end.winner === 'draw' ? 0 : end.winner === ai ? 10 - depth : depth - 10;
    const maximize = turn === ai;
    let best = maximize ? -Infinity : Infinity;
    for (const i of legal(board)) {
      board[i] = turn;
      const score = minimax(board, other(turn), ai, depth + 1, alpha, beta);
      board[i] = '';
      if (maximize) { best = Math.max(best, score); alpha = Math.max(alpha, best); }
      else { best = Math.min(best, score); beta = Math.min(beta, best); }
      if (beta <= alpha) break;
    }
    return best;
  }
  function optimalMove(board, mark) {
    if (result(board)) return null;
    const copy = board.slice();
    let best = -Infinity, choice = null;
    for (const i of legal(copy)) {
      copy[i] = mark;
      const score = minimax(copy, other(mark), mark, 1, -Infinity, Infinity);
      copy[i] = '';
      if (score > best) { best = score; choice = i; }
    }
    return choice;
  }
  function immediate(board, mark) {
    for (const i of legal(board)) {
      const copy = board.slice(); copy[i] = mark;
      if (result(copy)?.winner === mark) return i;
    }
    return null;
  }
  function chooseMove(board, mark, difficulty = 'hard', random = Math.random) {
    if (result(board)) return null;
    const spaces = legal(board);
    if (!spaces.length) return null;
    if (difficulty === 'hard') return optimalMove(board, mark);
    if (difficulty === 'medium') {
      const tactic = immediate(board, mark) ?? immediate(board, other(mark));
      if (tactic !== null) return tactic;
      if (random() < 0.65) return optimalMove(board, mark);
    }
    return spaces[Math.floor(random() * spaces.length)];
  }
  return {LINES, other, result, legal, fresh, play, replay, optimalMove, chooseMove};
});
