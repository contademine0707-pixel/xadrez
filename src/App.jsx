import React, { useState, useEffect, useRef } from 'react';
import { Chessboard } from 'react-chessboard';
import { Chess } from 'chess.js';
import { Trophy, User, Settings, MessageSquare, RotateCcw, History, ChevronRight } from 'lucide-react';

export default function ChessApp() {
  const [game, setGame] = useState(new Chess());
  const [gameMode, setGameMode] = useState('menu'); // 'menu', 'pvp', 'pve'
  const [playerColor, setPlayerColor] = useState('white');
  const [status, setStatus] = useState('Sua vez de jogar');
  const [moveHistory, setMoveHistory] = useState([]);
  const [chatMessages, setChatMessages] = useState([{ user: 'Sistema', text: 'Bem-vindo ao Chess Pro! Boa partida.', type: 'system' }]);
  const [chatInput, setChatInput] = useState('');
  const [whiteTime, setWhiteTime] = useState(600);
  const [blackTime, setBlackTime] = useState(600);
  const [isGameOver, setIsGameOver] = useState(false);
  const [boardTheme, setBoardTheme] = useState({ dark: '#000000', light: '#ffffff' });
  const [userElo, setUserElo] = useState(1250);
  const [userRank, setUserRank] = useState('Bronze');

  const timerRef = useRef(null);

  useEffect(() => {
    if (!isGameOver && gameMode !== 'menu') {
      timerRef.current = setInterval(() => {
        if (game.turn() === 'w') setWhiteTime(prev => Math.max(0, prev - 1));
        else setBlackTime(prev => Math.max(0, prev - 1));
      }, 1000);
    }
    return () => clearInterval(timerRef.current);
  }, [game, isGameOver, gameMode]);

  useEffect(() => {
    if (whiteTime === 0 || blackTime === 0) {
      setIsGameOver(true);
      setStatus(whiteTime === 0 ? 'Pretas venceram por tempo!' : 'Brancas venceram por tempo!');
    }
  }, [whiteTime, blackTime]);

  function makeAMove(move) {
    try {
      if (isGameOver || gameMode === 'menu') return false;
      const gameCopy = new Chess();
      gameCopy.loadPgn(game.pgn());
      const result = gameCopy.move(move);
      
      if (result) {
        setGame(gameCopy);
        setMoveHistory(gameCopy.history());
        setStatus(gameCopy.isCheck() ? "Xeque!" : gameCopy.turn() === "w" ? "Vez das brancas" : "Vez das pretas");
        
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

  useEffect(() => {
    if (gameMode !== 'pve' || isGameOver || game.turn() !== 'b' || blackTime === 0) return;
    const id = setTimeout(() => {
      const moves = game.moves();
      if (moves.length) makeAMove(moves[Math.floor(Math.random() * moves.length)]);
    }, 600);
    return () => clearTimeout(id);
  }, [game, gameMode, isGameOver, blackTime === 0]);

  function onDrop(sourceSquare, targetSquare) {
    if (isGameOver || (gameMode === 'pve' && game.turn() !== 'w')) return false;
    let promotion = 'q';
    if (game.get(sourceSquare)?.type === 'p' && /[18]$/.test(targetSquare)) {
      const choice = window.prompt('Promoção: q (dama), r (torre), b (bispo), n (cavalo)', 'q');
      if (!choice || !['q','r','b','n'].includes(choice.toLowerCase())) return false;
      promotion = choice.toLowerCase();
    }
    const move = { from: sourceSquare, to: targetSquare, promotion };
    if (makeAMove(move)) return true;
    return false;
  }

  function sendChatMessage() {
    if (!chatInput.trim()) return;
    setChatMessages([...chatMessages, { user: 'Você', text: chatInput, type: 'user' }]);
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

  if (gameMode === 'menu') {
    return (
      <div className="min-h-screen bg-black text-white flex items-center justify-center p-4 font-sans">
        <div className="bg-[#111] p-10 rounded-3xl border border-gray-800 shadow-2xl text-center max-w-md w-full">
          <h1 className="text-4xl font-black mb-8 tracking-tighter text-white">CHESS <span className="text-gray-400">PRO</span></h1>
          <div className="flex flex-col gap-4">
            <button onClick={() => { resetGame(); setGameMode('pvp'); setStatus('Partida Local Iniciada'); }} className="bg-white text-black hover:bg-gray-200 py-4 rounded-xl font-bold text-lg transition-all transform hover:scale-105">Jogar contra Humano</button>
            <button onClick={() => { resetGame(); setGameMode('pve'); setStatus('Desafiando Robô...'); }} className="bg-gray-800 text-white hover:bg-gray-700 py-4 rounded-xl font-bold text-lg transition-all transform hover:scale-105">Jogar contra Robô</button>
          </div>
          <div className="mt-8 p-4 bg-black rounded-xl border border-gray-800">
            <p className="text-gray-500 text-sm uppercase font-bold">Perfil demonstrativo</p>
            <p className="text-xl font-bold text-white">Elo: {userElo} | {userRank}</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-black text-gray-100 flex items-center justify-center p-4 font-sans">
      <div className="max-w-7xl w-full grid grid-cols-1 lg:grid-cols-12 gap-8">
        
        <div className="lg:col-span-3 flex flex-col gap-4 order-2 lg:order-1">
          <PlayerCard name={gameMode === 'pve' ? "Robô básico" : "Adversário"} rating="1200" rank="Prata" color="black" active={game.turn() === 'b'} time={formatTime(blackTime)} />
          
          <div className="bg-[#111] p-5 rounded-2xl border border-gray-800 shadow-2xl flex flex-col h-[400px]">
            <h3 className="text-sm font-bold mb-4 flex items-center gap-2 text-gray-500 uppercase tracking-widest">
              <MessageSquare size={16} /> Chat local
            </h3>
            <div className="flex-1 overflow-y-auto text-sm space-y-3 mb-4 pr-2 custom-scrollbar">
              {chatMessages.map((msg, i) => (
                <div key={i} className="flex flex-col">
                  <span className={`text-xs font-bold ${msg.type === 'system' ? 'text-gray-400' : 'text-white'}`}>{msg.user}</span>
                  <span className="text-gray-400">{msg.text}</span>
                </div>
              ))}
            </div>
            <div className="flex gap-2">
              <input 
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && sendChatMessage()}
                className="flex-1 bg-black border border-gray-800 rounded-lg p-2 text-sm focus:outline-none focus:border-white transition-all"
                placeholder="Mensagem..."
              />
              <button onClick={sendChatMessage} className="bg-white text-black p-2 rounded-lg transition-colors">
                <ChevronRight size={18} />
              </button>
            </div>
          </div>

          <PlayerCard name="Você" rating={userElo} rank={userRank} color="white" active={game.turn() === 'w'} time={formatTime(whiteTime)} />
        </div>

        <div className="lg:col-span-6 flex flex-col items-center gap-6 order-1 lg:order-2">
          <div className="relative w-full max-w-[600px] aspect-square shadow-[0_20px_50px_rgba(0,0,0,1)] rounded-lg overflow-hidden border-8 border-[#111]">
            <Chessboard 
              position={game.fen()}
              arePiecesDraggable={!isGameOver && (gameMode !== "pve" || game.turn() === "w")} 
              onPieceDrop={onDrop} 
              boardOrientation={playerColor === 'white' ? 'white' : 'black'}
              customDarkSquareStyle={{ backgroundColor: boardTheme.dark }}
              customLightSquareStyle={{ backgroundColor: boardTheme.light }}
            />
          </div>
          
          <div className="flex gap-4 w-full max-w-[600px]">
            <button onClick={resetGame} className="flex-1 flex items-center justify-center gap-2 bg-[#111] hover:bg-gray-800 py-3 rounded-xl font-bold transition-all border border-gray-800">
              <RotateCcw size={18} /> Nova Partida
            </button>
            <button onClick={() => setGameMode('menu')} className="flex-1 flex items-center justify-center gap-2 bg-red-900/20 hover:bg-red-900/40 py-3 rounded-xl font-bold text-red-500 transition-all border border-red-900/50">
              Sair do Jogo
            </button>
          </div>
        </div>

        <div className="lg:col-span-3 flex flex-col gap-4 order-3">
          <div className="bg-[#111] p-5 rounded-2xl border border-gray-800 shadow-2xl">
            <h3 className="text-sm font-bold mb-4 flex items-center gap-2 text-gray-500 uppercase tracking-widest">
              <Trophy size={16} /> Status
            </h3>
            <p className="text-lg font-semibold text-white mb-4">{status}</p>
            <div className="grid grid-cols-2 gap-3 text-[10px] uppercase tracking-tighter text-gray-500">
              <div className="bg-black p-2 rounded border border-gray-800">Turno: <span className="text-white block font-bold">{game.turn() === 'w' ? 'Brancas' : 'Pretas'}</span></div>
              <div className="bg-black p-2 rounded border border-gray-800">Resultado: <span className="text-white block font-bold">{isGameOver ? 'Finalizado' : 'Em curso'}</span></div>
            </div>
          </div>

          <div className="bg-[#111] p-5 rounded-2xl border border-gray-800 shadow-2xl flex flex-col h-[250px]">
            <h3 className="text-sm font-bold mb-4 flex items-center gap-2 text-gray-500 uppercase tracking-widest">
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

          <div className="bg-[#111] p-5 rounded-2xl border border-gray-800 shadow-2xl">
            <h3 className="text-sm font-bold mb-4 flex items-center gap-2 text-gray-500 uppercase tracking-widest">
              <Settings size={16} /> Tabuleiro
            </h3>
            <div className="space-y-3">
              <label className="block text-xs text-gray-500">Estilo de Cores</label>
              <div className="grid grid-cols-4 gap-2">
                <button onClick={() => setBoardTheme({dark: '#000000', light: '#ffffff'})} className="w-full h-6 rounded-full bg-white border border-gray-400" title="Preto e Branco" />
                <button onClick={() => setBoardTheme({dark: '#779556', light: '#ebecd0'})} className="w-full h-6 rounded-full bg-[#779556] border border-gray-400" title="Verde" />
                <button onClick={() => setBoardTheme({dark: '#4b63a8', light: '#d1d5db'})} className="w-full h-6 rounded-full bg-[#4b63a8] border border-gray-400" title="Azul" />
                <button onClick={() => setBoardTheme({dark: '#b58863', light: '#f0d9b5'})} className="w-full h-6 rounded-full bg-[#b58863] border border-gray-400" title="Madeira" />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function PlayerCard({ name, rating, rank, color, active, time }) {
  return (
    <div className={`flex items-center justify-between p-4 rounded-2xl border transition-all duration-300 ${active ? 'bg-[#1a1a1a] border-white shadow-[0_0_15px_rgba(255,255,255,0.1)]' : 'bg-black border-gray-800 opacity-60'}`}>
      <div className="flex items-center gap-3">
        <div className={`w-10 h-10 rounded-full flex items-center justify-center shadow-inner ${color === 'white' ? 'bg-white text-black' : 'bg-gray-800 text-white'}`}>
          <User size={20} />
        </div>
        <div className="flex flex-col">
          <p className="font-bold text-sm">{name}</p>
          <div className="flex gap-2 items-center">
            <p className="text-[10px] text-gray-500 uppercase font-bold">Elo: {rating}</p>
            <span className="text-[9px] bg-gray-800 text-gray-300 px-1 rounded font-bold uppercase">{rank}</span>
          </div>
        </div>
      </div>
      <div className={`text-xl font-mono font-bold ${active ? 'text-white' : 'text-gray-600'}`}>{time}</div>
    </div>
  );
}