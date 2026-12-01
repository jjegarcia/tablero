import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { getSquareType, gridSize } from './board.js'
import { cellKey, moveGameTile, returnGameTile, temporaryColumns, temporaryRows, tiles, undoGameMove } from './tiles.js'
import './style.css'

const savedGameKey = 'tablero-game-state-v1'
const tileIds = new Set(tiles.map((tile) => tile.id))

const squareLabels = {
  'triple-word': { short: 'TW', description: 'Triple word score' },
  'double-word': { short: 'DW', description: 'Double word score' },
  'triple-letter': { short: 'TL', description: 'Triple letter score' },
  'double-letter': { short: 'DL', description: 'Double letter score' },
  start: { short: '★', description: 'Start, double word score' },
}

function validPlacements(placements) {
  if (!placements || typeof placements !== 'object' || Array.isArray(placements)) return false
  const tileIdsInPlay = new Set()
  for (const [key, tileId] of Object.entries(placements)) {
    const validBoardCell = /^(0|[1-9]\d*)$/.test(key) && Number(key) < gridSize * gridSize
    const temporaryCell = /^temporary-(0|[1-9]\d*)$/.exec(key)
    const validTemporaryCell = temporaryCell && Number(temporaryCell[1]) < temporaryColumns * temporaryRows
    if ((!validBoardCell && !validTemporaryCell) || !tileIds.has(tileId) || tileIdsInPlay.has(tileId)) return false
    tileIdsInPlay.add(tileId)
  }
  return true
}

function loadGame() {
  try {
    const saved = localStorage.getItem(savedGameKey)
    if (!saved) return { game: { placements: {}, history: [] }, warning: '' }
    const game = JSON.parse(saved)
    if (
      !game ||
      !validPlacements(game.placements) ||
      !Array.isArray(game.history) ||
      !game.history.every(validPlacements)
    ) {
      return { game: { placements: {}, history: [] }, warning: 'Saved moves were invalid, so a new board was started.' }
    }
    return { game, warning: '' }
  } catch {
    return { game: { placements: {}, history: [] }, warning: 'Saved moves could not be loaded, so a new board was started.' }
  }
}

function Board() {
  const [loadedGame] = useState(loadGame)
  const [game, setGame] = useState(loadedGame.game)
  const [selectedId, setSelectedId] = useState(null)
  const [drag, setDrag] = useState(null)
  const [message, setMessage] = useState('')
  const [storageWarning, setStorageWarning] = useState(loadedGame.warning)
  const pointer = useRef(null)
  const suppressClick = useRef(false)
  const tileById = Object.fromEntries(tiles.map((tile) => [tile.id, tile]))
  const { placements } = game
  const placedIds = new Set(Object.values(placements))

  useEffect(() => {
    try {
      localStorage.setItem(savedGameKey, JSON.stringify(game))
    } catch {
      setStorageWarning('Moves could not be saved in this browser.')
    }
  }, [game])

  function tileName(tile) {
    return tile.letter ? `${tile.letter}, ${tile.points} points` : 'Blank, 0 points'
  }

  function selectTile(tile) {
    if (suppressClick.current) {
      suppressClick.current = false
      return
    }
    const selected = selectedId !== tile.id
    setSelectedId(selected ? tile.id : null)
    setMessage(selected ? `${tileName(tile)} selected. Choose an empty square.` : 'Tile deselected.')
  }

  function moveTile(tileId, cellIndex, area = 'board') {
    const key = cellKey(cellIndex, area)
    if (placements[key] && placements[key] !== tileId) {
      setMessage('That square is occupied. Choose an empty square.')
      return
    }
    setGame((current) => moveGameTile(current, tileId, cellIndex, area))
    setSelectedId(null)
    const location = area === 'board'
      ? `${String.fromCharCode(65 + Math.floor(cellIndex / gridSize))}${cellIndex % gridSize + 1}`
      : `temporary row ${Math.floor(cellIndex / temporaryColumns) + 1}, column ${cellIndex % temporaryColumns + 1}`
    setMessage(`${tileName(tileById[tileId])} placed at ${location}.`)
  }

  function onPointerDown(event, tile) {
    if (event.button !== 0 || !event.isPrimary) return
    pointer.current = { id: event.pointerId, tileId: tile.id, x: event.clientX, y: event.clientY, moved: false }
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  function onPointerMove(event) {
    const active = pointer.current
    if (!active || active.id !== event.pointerId) return
    if (!active.moved && Math.hypot(event.clientX - active.x, event.clientY - active.y) < 6) return
    active.moved = true
    setDrag({ tileId: active.tileId, x: event.clientX, y: event.clientY })
  }

  function onPointerUp(event) {
    const active = pointer.current
    if (!active || active.id !== event.pointerId) return
    pointer.current = null
    setDrag(null)
    if (!active.moved) return

    suppressClick.current = true
    window.setTimeout(() => { suppressClick.current = false }, 0)
    const cell = document.elementFromPoint(event.clientX, event.clientY)?.closest('[data-cell-index]')
    if (cell) {
      moveTile(active.tileId, Number(cell.dataset.cellIndex), cell.dataset.area)
    } else {
      setMessage('Drop the tile on an empty grid square.')
    }
  }

  function tileButton(tile, coordinate = null) {
    return (
      <button
        type="button"
        className={`tile${coordinate ? ' tile--board' : ''}${selectedId === tile.id ? ' tile--selected' : ''}${drag?.tileId === tile.id ? ' tile--dragging' : ''}`}
        aria-label={`${tileName(tile)}${coordinate ? `, at ${coordinate}` : ''}`}
        aria-pressed={selectedId === tile.id}
        onClick={() => selectTile(tile)}
        onPointerDown={(event) => onPointerDown(event, tile)}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={() => { pointer.current = null; setDrag(null) }}
      >
        <span>{tile.letter}</span>
        <span className="tile-points" aria-hidden="true">{tile.points}</span>
      </button>
    )
  }

  return (
    <main className="board-page">
      <div className="game-layout">
      <div className="board-layout">
        <div className="column-labels" aria-hidden="true">
          {Array.from({ length: gridSize }, (_, column) => (
            <span key={column}>{column + 1}</span>
          ))}
        </div>
        <div className="row-labels" aria-hidden="true">
          {Array.from({ length: gridSize }, (_, row) => (
            <span key={row}>{String.fromCharCode(65 + row)}</span>
          ))}
        </div>
        <div className="board" role="grid" aria-label="15 by 15 grid">
          {Array.from({ length: gridSize }, (_, row) => (
            <div className="board-row" role="row" key={row}>
              {Array.from({ length: gridSize }, (_, column) => {
                const type = getSquareType(row, column)
                const label = squareLabels[type]
                const cellIndex = row * gridSize + column
                const tile = tileById[placements[cellIndex]]
                const coordinate = `${String.fromCharCode(65 + row)}${column + 1}`

                return (
                  <div
                    className={`board-cell board-cell--${type}`}
                    role="gridcell"
                    data-cell-index={cellIndex}
                    data-area="board"
                    key={column}
                  >
                    {tile ? tileButton(tile, coordinate) : (
                      <button
                        type="button"
                        className="cell-target"
                        aria-label={`${coordinate}${label ? `, ${label.description}` : ''}`}
                        onClick={() => {
                          if (selectedId) moveTile(selectedId, cellIndex)
                          else setMessage('Select a tile first.')
                        }}
                      >
                        {label?.short}
                      </button>
                    )}
                  </div>
                )
              })}
            </div>
          ))}
        </div>
      </div>
      <aside className="game-sidebar">
      <section className="temporary-section" aria-label="Temporary tile area">
        <div className="temporary-grid" role="grid" aria-label="Temporary tile grid, 2 rows and 8 columns">
          {Array.from({ length: temporaryRows }, (_, row) => (
            <div className="temporary-row" role="row" key={row}>
              {Array.from({ length: temporaryColumns }, (_, column) => {
                const cellIndex = row * temporaryColumns + column
                const tile = tileById[placements[cellKey(cellIndex, 'temporary')]]
                const coordinate = `temporary row ${row + 1}, column ${column + 1}`
                return (
                  <div className="temporary-cell" role="gridcell" data-cell-index={cellIndex} data-area="temporary" key={column}>
                    {tile ? tileButton(tile, coordinate) : (
                      <button
                        type="button"
                        className="cell-target"
                        aria-label={coordinate}
                        onClick={() => {
                          if (selectedId) moveTile(selectedId, cellIndex, 'temporary')
                          else setMessage('Select a tile first.')
                        }}
                      />
                    )}
                  </div>
                )
              })}
            </div>
          ))}
        </div>
      </section>
      <section className="tile-section" aria-label="Tile rack">
        <p className="status" role="status">{message}</p>
        <div className="rack-controls">
          <button
            type="button"
            className="return-button icon-button"
            aria-label="Restart game"
            title="Restart game"
            disabled={Object.keys(placements).length === 0 && game.history.length === 0}
            onClick={() => {
              setGame({ placements: {}, history: [] })
              setSelectedId(null)
              setDrag(null)
              pointer.current = null
              setMessage('Game restarted.')
            }}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M20 11a8 8 0 1 1-2.34-5.66L20 8" />
              <path d="M20 4v4h-4" />
            </svg>
          </button>
          <button
            type="button"
            className="return-button icon-button"
            aria-label="Return selected tile"
            title="Return selected tile"
            disabled={!selectedId || !placedIds.has(selectedId)}
            onClick={() => {
              setGame((current) => returnGameTile(current, selectedId))
              setMessage(`${tileName(tileById[selectedId])} returned to the tiles.`)
              setSelectedId(null)
            }}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-6v-7h-4v7H4a1 1 0 0 1-1-1z" />
            </svg>
          </button>
          <button
            type="button"
            className="return-button icon-button"
            aria-label="Undo last move"
            title="Undo last move"
            disabled={game.history.length === 0}
            onClick={() => {
              setGame(undoGameMove)
              setSelectedId(null)
              setMessage('Last tile move undone.')
            }}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M9 14 4 9l5-5" />
              <path d="M4 9h9a7 7 0 0 1 0 14h-2" />
            </svg>
          </button>
          <span className="remaining-count">{tiles.length - placedIds.size} remaining</span>
        </div>
        {storageWarning && <p className="storage-warning" role="alert">{storageWarning}</p>}
        <div className="tile-tray">
          {tiles.filter((tile) => !placedIds.has(tile.id)).map((tile) => (
            <div key={tile.id}>{tileButton(tile)}</div>
          ))}
        </div>
      </section>
      </aside>
      </div>
      {drag && (
        <div className="drag-preview" style={{ left: drag.x, top: drag.y }} aria-hidden="true">
          <span>{tileById[drag.tileId].letter}</span>
          <span className="tile-points">{tileById[drag.tileId].points}</span>
        </div>
      )}
    </main>
  )
}

const app = document.querySelector('#app')

if (!app) {
  throw new Error('App mount point not found')
}

createRoot(app).render(<Board />)
