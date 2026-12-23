import { useEffect, useMemo } from 'react'
import { CircleGeometry } from 'three'
import { LAKES, RIVER, RIVER_HALF } from '../../config/worldConfig.ts'
import { groundClick } from '../commands.ts'
import { waterMaterial } from './groundMaterials.ts'
import { WATER_LEVEL } from './height.ts'
import { buildRibbon } from './ribbon.ts'

/** Гладь чуть шире русла: точную линию берега и пену рисует шейдер по глубине. */
export function Water() {
  const river = useMemo(() => buildRibbon([RIVER], RIVER_HALF + 2.4, () => WATER_LEVEL), [])
  const lakes = useMemo(
    () =>
      LAKES.map((lake) => {
        const geometry = new CircleGeometry(1, 40)
        geometry.rotateX(-Math.PI / 2)
        geometry.scale(lake.rx + 2.4, 1, lake.rz + 2.4)
        geometry.translate(lake.x, WATER_LEVEL, lake.z)
        return geometry
      }),
    [],
  )

  useEffect(
    () => () => {
      river.dispose()
      lakes.forEach((lake) => lake.dispose())
    },
    [river, lakes],
  )

  return (
    <group>
      {[river, ...lakes].map((geometry) => (
        <mesh key={geometry.uuid} geometry={geometry} material={waterMaterial} receiveShadow onClick={groundClick} />
      ))}
    </group>
  )
}
