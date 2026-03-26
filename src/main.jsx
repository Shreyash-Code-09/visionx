import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import VisionX from './VisionX.jsx'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <VisionX />
  </StrictMode>,
)
