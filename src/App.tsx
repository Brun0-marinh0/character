import Character from './components/organisms/Character'
import { useWalkTo } from './hooks/useWalkTo'
import './App.css'

function App() {
  const { stageRef, walkerRef, swingRef, walk, grab } = useWalkTo()

  return (
    <main className="stage" ref={stageRef}>
      <div className="stage__walker" ref={walkerRef}>
        <div className="stage__swing" ref={swingRef}>
          <Character walk={walk} grab={grab} />
        </div>
      </div>
    </main>
  )
}

export default App
