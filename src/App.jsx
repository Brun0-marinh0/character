import Character from './components/organisms/Character'
import { useWalkTrigger } from './hooks/useWalkTrigger'

function App() {
  const { ref, walk } = useWalkTrigger()

  return <Character ref={ref} walk={walk} />
}

export default App
