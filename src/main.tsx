import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { finnUtgave, settUtgave } from './utgave'
import { rute } from './features/rute'
import Hjem from './sider/Hjem'
import StatistikkSide from './sider/StatistikkSide'
import Test from './sider/Test'
import Tv from './sider/Tv'
import './stil.css'

const r = rute(location.pathname)
const utgave = r.type ? finnUtgave(r.type) : null
if (utgave) settUtgave(utgave)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {r.type === 'statistikk' ? <StatistikkSide /> : !utgave ? <Hjem /> : r.tv ? <Tv kode={r.kode} /> : <Test deler={r.kode ? [r.kode] : []} />}
  </StrictMode>,
)
