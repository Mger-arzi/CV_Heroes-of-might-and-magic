Пути к файлам задаются в src/config/assets.ts, модели замков в src/game/castles/GlbCastle.tsx.

horse.glb: конь героя. Quaternius, CC0.

knight.glb: рыцарь. LowPoly Animated Knight, Quaternius, CC0.
https://opengameart.org/content/lowpoly-animated-knight
Из FBX собран командой: node scripts/build-models.mjs knight <папка fbx> public/models/knight.glb

medieval-kit.glb: дома, мельницы, колодец, руины, деревья, камни, облака и мелочи.
KayKit Medieval Hexagon Pack 1.0, Kay Lousberg, CC0.
https://github.com/KayKit-Game-Assets/KayKit-Medieval-Hexagon-Pack-1.0
Собран командой: node scripts/build-models.mjs kit <папка gltf> public/models/medieval-kit.glb

characters/: жители у дорог.
https://huggingface.co/datasets/EntVista/metrixel-rigged-characters
Лицензия EVS Sample Assets 1.0: можно использовать в игре, нельзя класть в датасет для обучения 3D-моделей.
Модели упрощены с 60 до 8 тысяч треугольников, текстуры сжаты в WebP.

castles/, landmarks/: замки, колокольня и храм. Источник этих файлов в проекте не был записан.

../hdri/: мягкий свет неба. Kloofendal 48d Partly Cloudy (Pure Sky), Poly Haven, CC0.
