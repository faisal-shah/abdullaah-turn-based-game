"""Fetch the exact CC0 models and OFL fonts used by the game."""

from concurrent.futures import ThreadPoolExecutor
from json import dumps
from pathlib import Path
import subprocess
from urllib.parse import quote
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[1]
RAW = 'https://raw.githubusercontent.com'
KAYKIT = 'https://github.com/KayKit-Game-Assets'
FONT_REVISION = '97b86ff6f36da243cc5de16185f9e82eebec2970'


def model_pack(repo, revision, directory, files):
    base = f'{RAW}/KayKit-Game-Assets/{repo}/{revision}'
    for name, remote in files.items():
        yield (f'public/models/{name}.glb', f'{base}/{directory}/{remote}',
               f'{KAYKIT}/{repo}', 'KayKit / Kay Lousberg', 'CC0-1.0', 'licenses/KayKit-CC0.txt')


entries = list(model_pack(
    'KayKit-Character-Pack-Adventures-1.0', '672074b73ba276876a19e8816ecdc5241817ab47',
    'addons/kaykit_character_pack_adventures/Characters/gltf',
    {'player': 'Rogue.glb', 'mage': 'Mage.glb', 'guard': 'Knight.glb', 'hooded': 'Rogue_Hooded.glb'},
))
entries.extend(model_pack(
    'KayKit-Character-Pack-Skeletons-1.0', '15b62b9bad122f72926c10fb14d622c73819fa54',
    'addons/kaykit_character_pack_skeletons/Characters/gltf', {'skeleton': 'Skeleton_Warrior.glb'},
))
entries.extend(model_pack(
    'KayKit-Dungeon-Remastered-1.0', 'b0ca9bd96a8072ab36a3a5464f00ed1e06a16d07',
    'addons/kaykit_dungeon_remastered/Assets/gltf',
    {name: f'{source}.gltf.glb' for name, source in {
        'wall': 'wall', 'arch': 'wall_arched', 'grate': 'wall_gated',
        'floor': 'floor_tile_small', 'torch': 'torch_mounted', 'bed': 'bed_decorated',
        'barrel': 'barrel_large', 'crate': 'box_large', 'bookshelf': 'shelf_large',
        'table': 'table_medium_decorated_A', 'key': 'keyring', 'banner': 'banner_patternA_red',
        'column': 'column', 'candle': 'candle_triple', 'chest': 'chest',
    }.items() if name != 'chest'} | {'chest': 'chest.glb'},
))

for name, folder, filename, author in (
    ('cinzel', 'cinzel', 'Cinzel[wght].ttf', 'Natanael Gama'),
    ('crimson-pro', 'crimsonpro', 'CrimsonPro[wght].ttf', 'Jacques Le Bailly and the Crimson Pro Project Authors'),
):
    path = f'{RAW}/google/fonts/{FONT_REVISION}/ofl/{folder}'
    license_path = f'licenses/{name}-OFL.txt'
    entries.append((f'public/fonts/{name}.ttf', f'{path}/{quote(filename)}',
                    f'https://github.com/google/fonts/tree/main/ofl/{folder}', author, 'OFL-1.1', license_path))
    entries.append((license_path, f'{path}/OFL.txt', '', '', '', ''))

entries.append(('licenses/KayKit-CC0.txt',
                f'{RAW}/KayKit-Game-Assets/KayKit-Dungeon-Remastered-1.0/b0ca9bd96a8072ab36a3a5464f00ed1e06a16d07/LICENSE.txt',
                '', '', '', ''))


def download(entry):
    file, url, *_ = entry
    target = ROOT / file
    target.parent.mkdir(parents=True, exist_ok=True)
    with urlopen(Request(url, headers={'User-Agent': 'AbdullaahGameAssets'}), timeout=30) as response:
        contents = response.read()
    if target.suffix == '.txt':
        contents = ('\n'.join(line.rstrip() for line in contents.decode('utf8').splitlines()) + '\n').encode('utf8')
    target.write_bytes(contents)


if __name__ == '__main__':
    with ThreadPoolExecutor(max_workers=8) as pool:
        list(pool.map(download, entries))
    subprocess.run(['node', 'tools/trim-models.ts'], cwd=ROOT, check=True)
    manifest = {file.removeprefix('public/'): {
        'author': author, 'source': source, 'download': url, 'license': license_name, 'licenseFile': license_file,
    } for file, url, source, author, license_name, license_file in entries if file.startswith('public/')}
    (ROOT / 'assets').mkdir(exist_ok=True)
    (ROOT / 'assets/LICENSES.json').write_text(dumps(manifest, indent=2) + '\n', encoding='utf8', newline='\n')
