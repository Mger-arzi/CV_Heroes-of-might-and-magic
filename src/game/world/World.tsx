import { Castles } from '../castles/Castle.tsx'
import { Sites } from '../sites/Sites.tsx'
import { Characters } from '../characters/Characters.tsx'
import { Atmosphere } from './Atmosphere.tsx'
import { Bridge } from './Bridge.tsx'
import { Environment } from './Environment.tsx'
import { Fireworks } from './Fireworks.tsx'
import { Forests } from './Forests.tsx'
import { Glow } from './Glow.tsx'
import { Mountains } from './Mountains.tsx'
import { RouteMarks } from './RouteMarks.tsx'
import { Terrain } from './Terrain.tsx'
import { Water } from './Water.tsx'
import { WaterMirror } from './WaterMirror.tsx'
import { Wildlife } from './Wildlife.tsx'

export function World() {
  return (
    <group>
      <Terrain />
      <Water />
      <WaterMirror />
      <Bridge />
      <Forests />
      <Mountains />
      <Environment />
      <Atmosphere />
      <Glow />
      <Wildlife />
      <Characters />
      <Castles />
      <Sites />
      <RouteMarks />
      <Fireworks />
    </group>
  )
}
