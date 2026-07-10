import { useReducer, useEffect } from 'react'
import './App.css'

const GRID_SIZE = 25
const VIEWPORT_SIZE = 11
const HALF_VP = Math.floor(VIEWPORT_SIZE / 2)

const createGrid = () => {
  const grid = Array(GRID_SIZE).fill(null).map(() =>
    Array(GRID_SIZE).fill('wall')
  )

  const rooms = []

  for (let i = 0; i < 5; i++) {
    const roomW = Math.floor(Math.random() * 3) + 2
    const roomH = Math.floor(Math.random() * 3) + 2
    const startX = Math.floor(Math.random() * (GRID_SIZE - roomW - 1)) + 1
    const startY = Math.floor(Math.random() * (GRID_SIZE - roomH - 1)) + 1

    for (let y = startY; y < startY + roomH; y++) {
      for (let x = startX; x < startX + roomW; x++) {
        grid[y][x] = 'floor'
      }
    }

    rooms.push({
      cx: Math.floor(startX + roomW / 2),
      cy: Math.floor(startY + roomH / 2)
    })
  }

  for (let i = 0; i < rooms.length - 1; i++) {
    const a = rooms[i]
    const b = rooms[i + 1]

    let x = a.cx
    let y = a.cy

    while (x !== b.cx) {
      grid[y][x] = 'floor'
      x += Math.sign(b.cx - x)
    }
    while (y !== b.cy) {
      grid[y][x] = 'floor'
      y += Math.sign(b.cy - y)
    }
  }

  return grid
}

const getFloorTiles = (grid) => {
  const tiles = []
  for (let y = 0; y < GRID_SIZE; y++)
    for (let x = 0; x < GRID_SIZE; x++)
      if (grid[y][x] === 'floor') tiles.push({ x, y })
  return tiles
}

const isVisible = (x, y, player) => {
  const dx = x - player.x
  const dy = y - player.y
  return Math.sqrt(dx * dx + dy * dy) <= 5
}

const getInitialState = (floor = 1) => {
  const grid = createGrid()
  const floors = getFloorTiles(grid)
  const shuffle = [...floors].sort(() => Math.random() - 0.5)

  const enemyCount = Math.min(3 + floor - 1, 8)

  return {
    grid,
    player: { ...shuffle[0], hp: 20 },
    enemies: Array.from({ length: enemyCount }, (_, i) => ({
      id: i + 1,
      ...shuffle[i + 1],
      hp: 3
    })),
    stairs: shuffle[enemyCount + 1],
    potions: shuffle.slice(enemyCount + 2, enemyCount + 2 + Math.min(2 + floor, 6)).map((pos, i) => ({ id: i + 1, ...pos })),
    floor,
    score: 0,
    turn: 0,
    gameOver: false,
    won: false
  }
}

const initialState = getInitialState()

const moveEnemies = (enemies, newPlayer, grid, gameOverRef) => {
  return enemies.map(e => {
    const dx = newPlayer.x - e.x
    const dy = newPlayer.y - e.y

    let nx = e.x
    let ny = e.y

    if (Math.abs(dx) > Math.abs(dy)) {
      nx = e.x + Math.sign(dx)
    } else {
      ny = e.y + Math.sign(dy)
    }

    if (grid[ny][nx] === 'wall') return e

    const blockedByEnemy = enemies.some(other => other.id !== e.id && other.x === nx && other.y === ny)
    if (blockedByEnemy) return e

    if (nx === newPlayer.x && ny === newPlayer.y) {
      const newHp = newPlayer.hp - 1
      gameOverRef.hp = newHp
      gameOverRef.over = newHp <= 0
      return e
    }

    return { ...e, x: nx, y: ny }
  })
}

function reducer(state, action) {
  const { player, grid, enemies } = state

  if (action.type === 'MOVE') {
    let { x, y } = player

    if (action.dir === 'UP') y -= 1
    if (action.dir === 'DOWN') y += 1
    if (action.dir === 'LEFT') x -= 1
    if (action.dir === 'RIGHT') x += 1

    if (grid[y][x] === 'wall') return state

    const hitEnemy = enemies.find(e => e.x === x && e.y === y)

    let newPlayer = player
    let updatedEnemies = enemies
    let updatedPotions = state.potions
    let gameOver = false
    let killedCount = 0

    if (hitEnemy) {
      killedCount = hitEnemy.hp - 1 <= 0 ? 1 : 0

      updatedEnemies = enemies
        .map(e => e.id === hitEnemy.id ? { ...e, hp: e.hp - 1 } : e)
        .filter(e => e.hp > 0)

      const newHp = player.hp - 1
      gameOver = newHp <= 0
      newPlayer = { ...player, hp: newHp }
    } else {
      newPlayer = { ...player, x, y }
    }

    if (!gameOver && state.turn % 2 === 0) {
      const ref = { hp: newPlayer.hp, over: false }
      updatedEnemies = moveEnemies(updatedEnemies, newPlayer, grid, ref)
      newPlayer = { ...newPlayer, hp: ref.hp }
      gameOver = ref.over
    }

    const pickedPotion = updatedPotions.find(p => p.x === newPlayer.x && p.y === newPlayer.y)
    if (pickedPotion) {
      updatedPotions = updatedPotions.filter(p => p.id !== pickedPotion.id)
      newPlayer = { ...newPlayer, hp: Math.min(newPlayer.hp + 5, 20) }
    }

    if (!gameOver && updatedEnemies.length === 0 && newPlayer.x === state.stairs.x && newPlayer.y === state.stairs.y) {
      if (state.floor >= 5) return { ...state, player: newPlayer, won: true, score: state.score + killedCount }
      const next = getInitialState(state.floor + 1)
      return { ...next, player: { ...next.player, hp: newPlayer.hp }, score: state.score + killedCount }
    }

    return { ...state, player: newPlayer, enemies: updatedEnemies, potions: updatedPotions, gameOver, score: state.score + killedCount, turn: state.turn + 1 }
  }

  if (action.type === 'RESTART') {
    return getInitialState()
  }

  return state
}

function App() {
  const [state, dispatch] = useReducer(reducer, initialState)
  const { grid, player } = state

  useEffect(() => {
    const handleKey = (e) => {
      if (e.key === 'ArrowUp') dispatch({ type: 'MOVE', dir: 'UP' })
      if (e.key === 'ArrowDown') dispatch({ type: 'MOVE', dir: 'DOWN' })
      if (e.key === 'ArrowLeft') dispatch({ type: 'MOVE', dir: 'LEFT' })
      if (e.key === 'ArrowRight') dispatch({ type: 'MOVE', dir: 'RIGHT' })
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [])

  if (state.gameOver) return (
    <div className="game-over">
      <h1>GAME OVER</h1>
      <p>Score: {state.score}</p>
      <p>Floor: {state.floor}</p>
      <button onClick={() => dispatch({ type: 'RESTART' })}>PLAY AGAIN</button>
    </div>
  )

  if (state.won) return (
    <div className="game-over">
      <h1 style={{ color: '#4af' }}>YOU WIN</h1>
      <p>Score: {state.score}</p>
      <p>Floors Cleared: 5</p>
      <button onClick={() => dispatch({ type: 'RESTART' })}>PLAY AGAIN</button>
    </div>
  )

  const vpCells = []

  for (let vy = 0; vy < VIEWPORT_SIZE; vy++) {
    for (let vx = 0; vx < VIEWPORT_SIZE; vx++) {
      const worldX = player.x - HALF_VP + vx
      const worldY = player.y - HALF_VP + vy

      const outOfBounds = worldX < 0 || worldY < 0 || worldX >= GRID_SIZE || worldY >= GRID_SIZE
      const visible = !outOfBounds && isVisible(worldX, worldY, player)
      const cell = outOfBounds ? 'wall' : grid[worldY][worldX]

      const isPlayer = worldX === player.x && worldY === player.y
      const isEnemy = !outOfBounds && state.enemies.some(e => e.x === worldX && e.y === worldY)
      const isStairs = !outOfBounds && state.enemies.length === 0 && state.stairs.x === worldX && state.stairs.y === worldY
      const isPotion = !outOfBounds && state.potions.some(p => p.x === worldX && p.y === worldY)

      vpCells.push(
        <div
          key={`${vx}-${vy}`}
          className={`cell ${visible ? cell : 'hidden'} ${isPlayer ? 'player' : ''} ${visible && isEnemy ? 'enemy' : ''} ${visible && isStairs ? 'stairs' : ''} ${visible && isPotion ? 'potion' : ''}`}
        >
          {isPlayer && <span className="symbol">@</span>}
          {visible && isEnemy && (
            <>
              <span className="symbol">E</span>
              <div className="enemy-hp">
                {Array(state.enemies.find(e => e.x === worldX && e.y === worldY).hp).fill('●').join('')}
              </div>
            </>
          )}
          {visible && isStairs && <span className="symbol">▼</span>}
          {visible && isPotion && <span className="symbol">!</span>}
        </div>
      )
    }
  }

  return (
    <div>
      <div className="hud">
        <span>HP: {player.hp}/20</span>
        <span>Floor: {state.floor}</span>
        <span>Score: {state.score}</span>
        <span>Enemies: {state.enemies.length}</span>
      </div>
      <div className="grid">
        {vpCells}
      </div>
    </div>
  )
}

export default App