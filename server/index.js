const express = require('express');
const http = require('http');
const WebSocket = require('ws');
const cors = require('cors');

const app = express();
app.use(cors());

const server = http.createServer(app);
const wss = new WebSocket.Server({ server });

const TARGET_HOUR = 18;
const TARGET_MINUTE = 0;
const TARGET_SECOND = 0;

class BombGame {
  constructor() {
    this.reset();
  }

  reset() {
    this.wires = [
      { id: 1, color: 'red', cut: false, correct: false },
      { id: 2, color: 'blue', cut: false, correct: false },
      { id: 3, color: 'yellow', cut: false, correct: false },
      { id: 4, color: 'green', cut: false, correct: false },
      { id: 5, color: 'white', cut: false, correct: false },
      { id: 6, color: 'black', cut: false, correct: false },
    ];
    
    const correctWireIndex = Math.floor(Math.random() * 6);
    this.wires[correctWireIndex].correct = true;
    
    this.puzzles = [
      { id: 1, type: 'sequence', solved: false, answer: this.generateSequence() },
      { id: 2, type: 'math', solved: false, answer: Math.floor(Math.random() * 100) },
      { id: 3, type: 'pattern', solved: false, answer: this.generatePattern() },
    ];
    
    this.defused = false;
    this.exploded = false;
    this.mistakes = 0;
    this.maxMistakes = 3;
    this.startTime = Date.now();
  }

  generateSequence() {
    const sequences = [
      [1, 2, 3, 4],
      [4, 3, 2, 1],
      [2, 4, 1, 3],
      [3, 1, 4, 2],
    ];
    return sequences[Math.floor(Math.random() * sequences.length)];
  }

  generatePattern() {
    const patterns = ['circle', 'square', 'triangle', 'star'];
    return patterns[Math.floor(Math.random() * patterns.length)];
  }

  getTimeRemaining() {
    const now = new Date();
    const target = new Date();
    target.setHours(TARGET_HOUR, TARGET_MINUTE, TARGET_SECOND, 0);
    
    if (now >= target) {
      return { total: 0, hours: 0, minutes: 0, seconds: 0 };
    }
    
    const diff = target - now;
    return {
      total: diff,
      hours: Math.floor(diff / (1000 * 60 * 60)),
      minutes: Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60)),
      seconds: Math.floor((diff % (1000 * 60)) / 1000),
    };
  }

  cutWire(wireId) {
    const wire = this.wires.find(w => w.id === wireId);
    if (!wire || wire.cut) {
      return { success: false, message: '无效操作' };
    }
    
    wire.cut = true;
    
    if (wire.correct) {
      return { success: true, message: '正确！炸弹被拆除！', defused: true };
    } else {
      this.mistakes++;
      if (this.mistakes >= this.maxMistakes) {
        this.exploded = true;
        return { success: false, message: '💥 BOOM! 炸弹爆炸了！', exploded: true };
      }
      return { 
        success: false, 
        message: `错误！还有 ${this.maxMistakes - this.mistakes} 次机会！`,
        mistakes: this.mistakes 
      };
    }
  }

  solvePuzzle(puzzleId, answer) {
    const puzzle = this.puzzles.find(p => p.id === puzzleId);
    if (!puzzle || puzzle.solved) {
      return { success: false, message: '无效操作' };
    }
    
    const isCorrect = String(answer).toLowerCase() === String(puzzle.answer).toLowerCase();
    
    if (isCorrect) {
      puzzle.solved = true;
      const allSolved = this.puzzles.every(p => p.solved);
      return { 
        success: true, 
        message: '谜题解开！获得线索！',
        allSolved,
        hint: allSolved ? this.getWireHint() : null
      };
    } else {
      this.mistakes++;
      if (this.mistakes >= this.maxMistakes) {
        this.exploded = true;
        return { success: false, message: '💥 BOOM! 炸弹爆炸了！', exploded: true };
      }
      return { 
        success: false, 
        message: `答案错误！还有 ${this.maxMistakes - this.mistakes} 次机会！`,
        mistakes: this.mistakes 
      };
    }
  }

  getWireHint() {
    const correctWire = this.wires.find(w => w.correct);
    return `正确线索：电线颜色是 ${this.getColorHint(correctWire.color)}`;
  }

  getColorHint(color) {
    const hints = {
      red: '红色 🔴',
      blue: '蓝色 🔵',
      yellow: '黄色 🟡',
      green: '绿色 🟢',
      white: '白色 ⚪',
      black: '黑色 ⚫',
    };
    return hints[color];
  }

  getState() {
    return {
      timeRemaining: this.getTimeRemaining(),
      wires: this.wires.map(w => ({ ...w, correct: undefined })),
      puzzles: this.puzzles.map(p => ({ 
        id: p.id, 
        type: p.type, 
        solved: p.solved,
        question: this.getPuzzleQuestion(p)
      })),
      mistakes: this.mistakes,
      maxMistakes: this.maxMistakes,
      defused: this.defused,
      exploded: this.exploded,
    };
  }

  getPuzzleQuestion(puzzle) {
    switch (puzzle.type) {
      case 'sequence':
        return '找出数列规律，输入下一个数字：2, 4, 8, 16, ?';
      case 'math':
        return `计算：${puzzle.answer * 7} ÷ 7 = ?`;
      case 'pattern':
        return '图案谜题：圆形-方形-三角形-？';
      default:
        return '未知谜题';
    }
  }
}

const game = new BombGame();

wss.on('connection', (ws) => {
  console.log('新玩家连接！');
  
  ws.send(JSON.stringify({ type: 'state', data: game.getState() }));

  ws.on('message', (message) => {
    try {
      const { action, data } = JSON.parse(message);
      
      switch (action) {
        case 'cutWire':
          const wireResult = game.cutWire(data.wireId);
          ws.send(JSON.stringify({ type: 'wireResult', data: wireResult }));
          broadcast(game.getState());
          break;
          
        case 'solvePuzzle':
          const puzzleResult = game.solvePuzzle(data.puzzleId, data.answer);
          ws.send(JSON.stringify({ type: 'puzzleResult', data: puzzleResult }));
          broadcast(game.getState());
          break;
          
        case 'reset':
          game.reset();
          broadcast(game.getState());
          break;
          
        default:
          ws.send(JSON.stringify({ type: 'error', message: '未知操作' }));
      }
    } catch (error) {
      console.error('消息处理错误:', error);
    }
  });
});

function broadcast(state) {
  const message = JSON.stringify({ type: 'state', data: state });
  wss.clients.forEach(client => {
    if (client.readyState === WebSocket.OPEN) {
      client.send(message);
    }
  });
}

setInterval(() => {
  const state = game.getState();
  if (state.timeRemaining.total <= 0 && !game.defused && !game.exploded) {
    game.exploded = true;
    broadcast(game.getState());
  } else {
    broadcast(game.getState());
  }
}, 1000);

const PORT = process.env.PORT || 3003;
server.listen(PORT, () => {
  console.log(`💣 炸弹拆除游戏服务器运行在端口 ${PORT}`);
  console.log(`🎯 目标时间：${TARGET_HOUR}:00`);
});
