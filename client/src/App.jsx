import { useState, useEffect, useCallback, useRef } from 'react'
import './App.css'

function App() {
  const [gameState, setGameState] = useState(null)
  const [connected, setConnected] = useState(false)
  const [messages, setMessages] = useState([])
  const [puzzleAnswers, setPuzzleAnswers] = useState({})
  const [showExplosion, setShowExplosion] = useState(false)
  const [showSuccess, setShowSuccess] = useState(false)
  const [heartbeat, setHeartbeat] = useState(false)
  const wsRef = useRef(null)

  const addMessage = useCallback((msg) => {
    setMessages(prev => [...prev.slice(-4), { id: Date.now(), text: msg }])
  }, [])

  useEffect(() => {
    const ws = new WebSocket('ws://localhost:3003')
    wsRef.current = ws

    ws.onopen = () => {
      setConnected(true)
      addMessage('🔗 已连接到炸弹控制系统...')
    }

    ws.onmessage = (event) => {
      const data = JSON.parse(event.data)
      
      if (data.type === 'state') {
        setGameState(data.data)
        
        if (data.data.exploded && !showExplosion) {
          setShowExplosion(true)
          playSound('explosion')
        }
        if (data.data.defused && !showSuccess) {
          setShowSuccess(true)
          playSound('success')
        }
      }
      
      if (data.type === 'wireResult') {
        if (data.data.defused) {
          addMessage('🎉 ' + data.data.message)
        } else if (data.data.exploded) {
          addMessage('💥 ' + data.data.message)
        } else {
          addMessage('⚠️ ' + data.data.message)
        }
      }
      
      if (data.type === 'puzzleResult') {
        if (data.data.success) {
          addMessage('✅ ' + data.data.message)
          if (data.data.hint) {
            addMessage('💡 ' + data.data.hint)
          }
        } else if (data.data.exploded) {
          addMessage('💥 ' + data.data.message)
        } else {
          addMessage('❌ ' + data.data.message)
        }
      }
    }

    ws.onclose = () => {
      setConnected(false)
      addMessage('⚠️ 连接已断开')
    }

    return () => ws.close()
  }, [])

  useEffect(() => {
    const interval = setInterval(() => {
      setHeartbeat(prev => !prev)
    }, 500)
    return () => clearInterval(interval)
  }, [])

  const playSound = (type) => {
    const audioContext = new (window.AudioContext || window.webkitAudioContext)()
    const oscillator = audioContext.createOscillator()
    const gainNode = audioContext.createGain()
    
    oscillator.connect(gainNode)
    gainNode.connect(audioContext.destination)
    
    if (type === 'explosion') {
      oscillator.frequency.setValueAtTime(100, audioContext.currentTime)
      oscillator.frequency.exponentialRampToValueAtTime(20, audioContext.currentTime + 1)
      gainNode.gain.setValueAtTime(1, audioContext.currentTime)
      gainNode.gain.exponentialRampToValueAtTime(0.01, audioContext.currentTime + 1)
      oscillator.start(audioContext.currentTime)
      oscillator.stop(audioContext.currentTime + 1)
    } else if (type === 'success') {
      oscillator.frequency.setValueAtTime(523, audioContext.currentTime)
      oscillator.frequency.setValueAtTime(659, audioContext.currentTime + 0.1)
      oscillator.frequency.setValueAtTime(784, audioContext.currentTime + 0.2)
      gainNode.gain.setValueAtTime(0.3, audioContext.currentTime)
      gainNode.gain.exponentialRampToValueAtTime(0.01, audioContext.currentTime + 0.5)
      oscillator.start(audioContext.currentTime)
      oscillator.stop(audioContext.currentTime + 0.5)
    } else if (type === 'cut') {
      oscillator.frequency.setValueAtTime(800, audioContext.currentTime)
      oscillator.frequency.exponentialRampToValueAtTime(200, audioContext.currentTime + 0.1)
      gainNode.gain.setValueAtTime(0.2, audioContext.currentTime)
      gainNode.gain.exponentialRampToValueAtTime(0.01, audioContext.currentTime + 0.1)
      oscillator.start(audioContext.currentTime)
      oscillator.stop(audioContext.currentTime + 0.1)
    }
  }

  const cutWire = (wireId) => {
    if (wsRef.current && connected) {
      playSound('cut')
      wsRef.current.send(JSON.stringify({ action: 'cutWire', data: { wireId } }))
    }
  }

  const solvePuzzle = (puzzleId) => {
    if (wsRef.current && connected && puzzleAnswers[puzzleId]) {
      wsRef.current.send(JSON.stringify({ 
        action: 'solvePuzzle', 
        data: { puzzleId, answer: puzzleAnswers[puzzleId] } 
      }))
      setPuzzleAnswers(prev => ({ ...prev, [puzzleId]: '' }))
    }
  }

  const resetGame = () => {
    if (wsRef.current && connected) {
      setShowExplosion(false)
      setShowSuccess(false)
      setMessages([])
      wsRef.current.send(JSON.stringify({ action: 'reset' }))
    }
  }

  if (!gameState) {
    return (
      <div className="loading">
        <div className="loading-bomb">💣</div>
        <p>正在连接炸弹控制系统...</p>
      </div>
    )
  }

  const { timeRemaining, wires, puzzles, mistakes, maxMistakes, defused, exploded } = gameState

  return (
    <div className={`game-container ${exploded ? 'exploded' : ''} ${defused ? 'defused' : ''}`}>
      {showExplosion && (
        <div className="explosion-overlay">
          <div className="explosion-text">💥 BOOM! 💥</div>
          <p>炸弹爆炸了！你失败了！</p>
          <button className="reset-btn" onClick={resetGame}>重新开始</button>
        </div>
      )}
      
      {showSuccess && (
        <div className="success-overlay">
          <div className="success-text">🎉 成功拆除! 🎉</div>
          <p>恭喜你！炸弹已被拆除！</p>
          <p>你可以安心下班了！🎊</p>
          <button className="reset-btn" onClick={resetGame}>再玩一次</button>
        </div>
      )}

      <header className="game-header">
        <h1 className={`title ${heartbeat ? 'pulse' : ''}`}>
          💣 炸弹拆除系统 💣
        </h1>
        <div className="status-bar">
          <span className={`connection ${connected ? 'connected' : ''}`}>
            {connected ? '🟢 已连接' : '🔴 未连接'}
          </span>
          <span className="mistakes">
            错误次数: {Array(maxMistakes).fill(0).map((_, i) => (
              <span key={i} className={`heart ${i < maxMistakes - mistakes ? 'alive' : 'dead'}`}>
                {i < maxMistakes - mistakes ? '❤️' : '🖤'}
              </span>
            ))}
          </span>
        </div>
      </header>

      <div className="countdown-section">
        <div className="countdown-label">距离爆炸还有</div>
        <div className={`countdown ${timeRemaining.total < 300000 ? 'critical' : ''}`}>
          <div className="time-block">
            <span className="time-value">{String(timeRemaining.hours).padStart(2, '0')}</span>
            <span className="time-label">小时</span>
          </div>
          <span className="time-separator">:</span>
          <div className="time-block">
            <span className="time-value">{String(timeRemaining.minutes).padStart(2, '0')}</span>
            <span className="time-label">分钟</span>
          </div>
          <span className="time-separator">:</span>
          <div className="time-block">
            <span className="time-value">{String(timeRemaining.seconds).padStart(2, '0')}</span>
            <span className="time-label">秒</span>
          </div>
        </div>
        <div className="target-time">目标时间: 18:00:00</div>
      </div>

      <div className="game-content">
        <div className="wires-section">
          <h2>🔌 电线面板</h2>
          <p className="hint">剪断正确的电线拆除炸弹！</p>
          <div className="wires-container">
            {wires.map(wire => (
              <div 
                key={wire.id} 
                className={`wire ${wire.cut ? 'cut' : ''} wire-${wire.color}`}
                onClick={() => !wire.cut && !defused && !exploded && cutWire(wire.id)}
              >
                <div className="wire-line"></div>
                <div className="wire-connector left"></div>
                <div className="wire-connector right"></div>
                <span className="wire-label">{wire.color.toUpperCase()}</span>
                {wire.cut && <span className="cut-mark">✂️</span>}
              </div>
            ))}
          </div>
        </div>

        <div className="puzzles-section">
          <h2>🧩 解密面板</h2>
          <p className="hint">解开谜题获得线索！</p>
          <div className="puzzles-container">
            {puzzles.map(puzzle => (
              <div key={puzzle.id} className={`puzzle ${puzzle.solved ? 'solved' : ''}`}>
                <div className="puzzle-header">
                  <span className="puzzle-type">
                    {puzzle.type === 'sequence' && '🔢 数列谜题'}
                    {puzzle.type === 'math' && '➕ 数学谜题'}
                    {puzzle.type === 'pattern' && '🔷 图案谜题'}
                  </span>
                  {puzzle.solved && <span className="solved-badge">✅ 已解开</span>}
                </div>
                <p className="puzzle-question">{puzzle.question}</p>
                {!puzzle.solved && !defused && !exploded && (
                  <div className="puzzle-input">
                    <input
                      type="text"
                      placeholder="输入答案..."
                      value={puzzleAnswers[puzzle.id] || ''}
                      onChange={(e) => setPuzzleAnswers(prev => ({
                        ...prev,
                        [puzzle.id]: e.target.value
                      }))}
                      onKeyPress={(e) => e.key === 'Enter' && solvePuzzle(puzzle.id)}
                    />
                    <button onClick={() => solvePuzzle(puzzle.id)}>提交</button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="messages-section">
        <h3>📋 系统消息</h3>
        <div className="messages-container">
          {messages.map(msg => (
            <div key={msg.id} className="message">
              {msg.text}
            </div>
          ))}
        </div>
      </div>

      <div className="instructions">
        <h3>📖 游戏说明</h3>
        <ul>
          <li>🎯 目标：在下午6点前拆除炸弹</li>
          <li>✂️ 剪断正确的电线即可拆除炸弹</li>
          <li>🧩 解开谜题可以获得电线颜色线索</li>
          <li>❤️ 你只有3次错误机会</li>
          <li>⏰ 时间到未拆除，炸弹会爆炸！</li>
        </ul>
      </div>
    </div>
  )
}

export default App
