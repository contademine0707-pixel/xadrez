import React, { useState, useEffect, useRef } from 'react';
import { Chessboard } from 'react-chessboard';
import { Chess } from 'chess.js';
import { Trophy, User, Settings, MessageSquare, RotateCcw, History, Shield, Zap, ChevronRight } from 'lucide-react';

export default function ChessApp() {
  const [game, setGame] = useState(new Chess());
  const [playerColor, setPlayerColor] = useState('white');
  const [status, setStatus] = useState('Sua vez de jogar');
  const [moveHistory, setMoveHistory] = useState([]);
  const [chatMessages, setChatMessages] = useState([{ user: 'Sistema', text: 'Bem-vindo ao Chess Pro! Boa partida.', type: 'system' }]);
  const [chatInput, setChatInput] = useState('');
  const [whiteTime, setWhiteTime] = useState(600);
  const [blackTime, setBlackTime] = useState(600);
  const [isGameOver, setIsGameOver] = useState(false);
  const [boardTheme, setBoardTheme] = useState({ dark: '#779556', light: '#ebecd0' });

  const timerRef = useRef(null);

  useEffect(() => {
    if (!isGameOver) {
      timerRef.current = setInterval(() => {
        if (game.turn() === 'w') setWhiteTime(prev => Math.max(0, prev - 1));
        else setBlackTime(prev => Math.max(0, prev - 1));
      }, 1000);
    }
    return () => clearInterval(timerRef.current);
  }, [game, isGameOver]);

  useEffect(() => {
    if (whiteTime === 0 || blackTime === 0) {
      setIsGameOver(true);
      setStatus(whiteTime === 0 ? 'Pretas venceram por tempo!' : 'Brancas venceram por tempo!');
    }
  }, [whiteTime, blackTime]);

  function makeAMove(move) {
    try {
      if (isGameOver) return false;
      const gameCopy = new Chess();
      gameCopy.loadPgn(game.pgn());
      const result = gameCopy.move(move);
      
      if (result) {
        setGame(gameCopy);
        setMoveHistory(gameCopy.history());
        setStatus(gameCopy.isCheck() ? 'Xeque!' : (gameCopy.turn() === 'w' ? 'Vez das brancas' : 'Vez das pretas'));
        
        if (gameCopy.isGameOver()) {
          setIsGameOver(true);
          if (gameCopy.isCheckmate()) setStatus(`Xeque-mate! ${gameCopy.turn() === 'w' ? 'Pretas' : 'Brancas'} venceram!`);
          else if (gameCopy.isDraw()) setStatus('Empate!');
          else setStatus('Fim de jogo!');
        }
        return true;
      }
    } catch (e) { return false; }
    return false;
  }

  function onDrop(sourceSquare, targetSquare) {
    if (isGameOver) return false;
    const piece = game.get(sourceSquare);
    let promotion = 'q';
    if (piece?.type === 'p' && /[18]$/.test(targetSquare)) {
      const choice = window.prompt('Promoção: q = dama, r = torre, b = bispo, n = cavalo', 'q');
      if (choice === null) return false;
      promotion = choice.toLowerCase();
      if (!['q','r','b','n'].includes(promotion)) return false;
    }
    const move = { from: sourceSquare, to: targetSquare, promotion };
    if (makeAMove(move)) return true;
    return false;
  }

  function sendChatMessage() {
    if (!chatInput.trim()) return;
    setChatMessages([...chatMessages, { user: game.turn() === 'w' ? 'Brancas' : 'Pretas', text: chatInput, type: 'user' }]);
    setChatInput('');
  }

  function resetGame() {
    setGame(new Chess());
    setWhiteTime(600);
    setBlackTime(600);
    setMoveHistory([]);
    setIsGameOver(false);
    setStatus('Sua vez de jogar');
  }

  const formatTime = (seconds) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  return (
    <div className="min-h-screen bg-[#161512] text-gray-100 flex items-center justify-center p-4 font-sans">
      <div className="max-w-7xl w-full grid grid-cols-1 lg:grid-cols-12 gap-8">
        
        {/* Coluna Esquerda: Jogadores e Chat */}
        <div className="lg:col-span-3 flex flex-col gap-4 order-2 lg:order-1">
          <PlayerCard name="Pretas" rating="Local" color="black" active={game.turn() === 'b'} time={formatTime(blackTime)} />
          
          <div className="bg-[#262421] p-5 rounded-2xl border border-gray-800 shadow-2xl flex flex-col h-[400px]">
            <h3 className="text-sm font-bold mb-4 flex items-center gap-2 text-gray-400 uppercase tracking-widest">
              <MessageSquare size={16} /> Chat local
            </h3>
            <div className="flex-1 overflow-y-auto text-sm space-y-3 mb-4 pr-2 custom-scrollbar">
              {chatMessages.map((msg, i) => (
                <div key={i} className="flex flex-col">
                  <span className={`text-xs font-bold ${msg.type === 'system' ? 'text-yellow-500' : 'text-blue-400'}`}>{msg.user}</span>
                  <span className="text-gray-300">{msg.text}</span>
                </div>
              ))}
            </div>
            <div className="flex gap-2">
              <input 
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && sendChatMessage()}
                className="flex-1 bg-[#1a1917] border border-gray-700 rounded-lg p-2 text-sm focus:outline-none focus:border-green-500 transition-all"
                placeholder="Mensagem..."
              />
              <button onClick={sendChatMessage} className="bg-green-600 hover:bg-green-500 p-2 rounded-lg transition-colors">
                <ChevronRight size={18} />
              </button>
            </div>
          </div>

          <PlayerCard name="Brancas" rating="Local" color="white" active={game.turn() === 'w'} time={formatTime(whiteTime)} />
        </div>

        {/* Centro: Tabuleiro */}
        <div className="lg:col-span-6 flex flex-col items-center gap-6 order-1 lg:order-2">
          <div className="relative w-full max-w-[600px] aspect-square shadow-[0_20px_50px_rgba(0,0,0,0.8)] rounded-lg overflow-hidden border-8 border-[#262421]">
            <Chessboard 
              position={game.fen()}
              arePiecesDraggable={!isGameOver} 
              onPieceDrop={onDrop} 
              boardOrientation={playerColor === 'white' ? 'white' : 'black'}
              customDarkSquareStyle={{ backgroundColor: boardTheme.dark }}
              customLightSquareStyle={{ backgroundColor: boardTheme.light }}
            />
          </div>
          
          <div className="flex gap-4 w-full max-w-[600px]">
            <button onClick={resetGame} className="flex-1 flex items-center justify-center gap-2 bg-[#312e2b] hover:bg-[#3d3a36] py-3 rounded-xl font-bold transition-all border border-gray-700">
              <RotateCcw size={18} /> Nova Partida
            </button>
            <button disabled={isGameOver} onClick={() => { if (window.confirm("O jogador da vez deseja desistir?")) { setIsGameOver(true); setStatus(game.turn() === "w" ? "Pretas venceram por desistência!" : "Brancas venceram por desistência!"); } }} className="flex-1 flex items-center justify-center gap-2 bg-red-900/30 hover:bg-red-900/50 py-3 rounded-xl font-bold text-red-400 transition-all border border-red-900/50">
              Desistir
            </button>
          </div>
        </div>

        {/* Coluna Direita: Status, Histórico e Configs */}
        <div className="lg:col-span-3 flex flex-col gap-4 order-3">
          <div className="bg-[#262421] p-5 rounded-2xl border border-gray-800 shadow-2xl">
            <h3 className="text-sm font-bold mb-4 flex items-center gap-2 text-gray-400 uppercase tracking-widest">
              <Trophy size={16} className="text-yellow-500" /> Status
            </h3>
            <p className="text-lg font-semibold text-white mb-4">{status}</p>
            <div className="grid grid-cols-2 gap-3 text-[10px] uppercase tracking-tighter text-gray-500">
              <div className="bg-[#1a1917] p-2 rounded border border-gray-800">Turno: <span className="text-white block font-bold">{game.turn() === 'w' ? 'Brancas' : 'Pretas'}</span></div>
              <div className="bg-[#1a1917] p-2 rounded border border-gray-800">Resultado: <span className="text-white block font-bold">{isGameOver ? 'Finalizado' : 'Em curso'}</span></div>
            </div>
          </div>

          <div className="bg-[#262421] p-5 rounded-2xl border border-gray-800 shadow-2xl flex flex-col h-[250px]">
            <h3 className="text-sm font-bold mb-4 flex items-center gap-2 text-gray-400 uppercase tracking-widest">
              <History size={16} /> Histórico
            </h3>
            <div className="flex-1 overflow-y-auto grid grid-cols-2 gap-x-4 gap-y-1 text-xs font-mono text-gray-400 custom-scrollbar">
              {moveHistory.map((move, i) => (
                <div key={i} className="flex gap-2">
                  <span className="text-gray-600 w-4">{Math.floor(i/2)+1}.</span>
                  <span className="text-gray-200">{move}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-[#262421] p-5 rounded-2xl border border-gray-800 shadow-2xl">
            <h3 className="text-sm font-bold mb-4 flex items-center gap-2 text-gray-400 uppercase tracking-widest">
              <Settings size={16} /> Personalização
            </h3>
            <div className="space-y-3">
              <label className="block text-xs text-gray-500">Cores do Tabuleiro</label>
              <div className="flex gap-2">
                <button onClick={() => setBoardTheme({dark: '#779556', light: '#ebecd0'})} className="w-6 h-6 rounded-full bg-[#779556] border border-white/20" />
                <button onClick={() => setBoardTheme({dark: '#4b63a8', light: '#d1d5db'})} className="w-6 h-6 rounded-full bg-[#4b63a8] border border-white/20" />
                <button onClick={() => setBoardTheme({dark: '#b58863', light: '#f0d9b5'})} className="w-6 h-6 rounded-full bg-[#b58863] border border-white/20" />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function PlayerCard({ name, rating, color, active, time }) {
  return (
    <div className={`flex items-center justify-between p-4 rounded-2xl border transition-all duration-300 ${active ? 'bg-[#262421] border-green-500 shadow-[0_0_15px_rgba(34,197,94,0.2)]' : 'bg-[#1a1917] border-gray-800 opacity-80'}`}>
      <div className="flex items-center gap-3">
        <div className={`w-10 h-10 rounded-full flex items-center justify-center shadow-inner ${color === 'white' ? 'bg-gray-200 text-black' : 'bg-gray-800 text-white'}`}>
          <User size={20} />
        </div>
        <div>
          <p className="font-bold text-sm">{name}</p>
          <p className="text-[10px] text-gray-500 uppercase font-bold">{rating}</p>
        </div>
      </div>
      <div className={`text-xl font-mono font-bold ${active ? 'text-green-400' : 'text-gray-400'}`}>{time}</div>
    </div>
  );
}