"""Pack local Sketchfab GLB or zipped glTF 2.0 files for the optional in-game skins."""
import argparse
import base64
import json
import mimetypes
import posixpath
import struct
import zipfile
from pathlib import Path
from urllib.parse import unquote

ROOT = Path(__file__).resolve().parents[1] / 'web'
NAMES = {'xelqoris': 7, 'nyxarion': 8, 'nytharion': 8, 'solvarion': 9}


def pack(data, read_asset=None):
    binary = b''
    if data.startswith(b'glTF'):
        _, version, size, count, tag = struct.unpack_from('<4sIII4s', data)
        if version != 2 or size != len(data) or tag != b'JSON':
            raise ValueError('Expected a GLB 2.0 file')
        doc = json.loads(data[20:20+count])
        binary = data[28+count:]
    else:
        doc = json.loads(data)
    if not doc.get('meshes') or doc['asset']['version'] != '2.0':
        raise ValueError('Missing glTF 2.0 meshes')
    for ext in doc.get('extensionsRequired', []):
        if ext in ('KHR_draco_mesh_compression', 'EXT_meshopt_compression', 'KHR_texture_basisu'):
            raise ValueError('Please export without ' + ext)

    def resource(uri):
        if uri.startswith('data:') and ';base64,' in uri:
            return base64.b64decode(uri.split(',', 1)[1])
        if not read_asset:
            raise ValueError('External asset missing. Put the glTF and textures in a ZIP')
        return read_asset(unquote(uri))

    blob = bytearray()

    def append(chunk):
        blob.extend(bytes(-len(blob) % 4))
        offset = len(blob)
        blob.extend(chunk)
        return offset

    offsets = []
    for buf in doc['buffers']:
        raw = resource(buf['uri']) if 'uri' in buf else binary
        if len(raw) < buf['byteLength']:
            raise ValueError('Incomplete glTF buffer')
        offsets.append(append(raw[:buf['byteLength']]))
    for view in doc['bufferViews']:
        view['byteOffset'] = view.get('byteOffset', 0) + offsets[view['buffer']]
        view['buffer'] = 0
    for image in doc.get('images', []):
        uri = image.pop('uri', None)
        if uri:
            tex = resource(uri)
            mime = uri[5:].split(';')[0] if uri.startswith('data:') else mimetypes.guess_type(uri)[0]
            image['mimeType'] = image.get('mimeType') or mime
            image['bufferView'] = len(doc['bufferViews'])
            doc['bufferViews'].append(dict(buffer=0, byteOffset=append(tex), byteLength=len(tex)))
    doc['buffers'] = [dict(byteLength=len(blob))]
    blob.extend(bytes(-len(blob) % 4))
    meta = json.dumps(doc, separators=(',', ':')).encode()
    meta += b' ' * (-len(meta) % 4)
    header = struct.pack('<4sIII4s', b'glTF', 2, 28 + len(meta) + len(blob), len(meta), b'JSON')
    return header + meta + struct.pack('<I4s', len(blob), b'BIN\0') + blob


def model(path):
    if not zipfile.is_zipfile(path):
        return pack(path.read_bytes())
    with zipfile.ZipFile(path) as archive:
        options = [n for n in archive.namelist() if n.lower().endswith(('.glb', '.gltf')) and '__MACOSX' not in n]
        if not options:
            raise ValueError('No GLB or glTF in ' + path.name + '. Export a GLB 2.0 first.')
        entry = max(options, key=lambda n: archive.getinfo(n).file_size)
        print('Using', entry)
        # Resolve assets solely inside this archive. Nothing is extracted to the filesystem.
        def read(name):
            key = posixpath.normpath(posixpath.join(posixpath.dirname(entry), name))
            return archive.read(key)
        return pack(archive.read(entry), read)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('files', nargs='+', type=Path, help='ZIP or GLB named for each champion')
    args = parser.parse_args()
    for file in args.files:
        ch = next((value for name, value in NAMES.items() if name in file.stem.lower()), None)
        if not ch:
            parser.error('Include the champion name in the filename of ' + file.name)
        raw = model(file)
        dest = ROOT / 'heroes' / f'custom-{ch}.js'
        # Base64 chunks support opening the game from disk without fetch or an HTTP server.
        with dest.open('w', encoding='ascii') as out:
            out.write(f'RiftModels.load({ch},{len(raw)},[\n')
            for start in range(0, len(raw), 196608):
                out.write('"' + base64.b64encode(raw[start:start+196608]).decode() + '",\n')
            out.write(']);\n')
        print('Installed', dest, len(raw), 'bytes before encoding')
    ids = [i for i in (7,8,9) if (ROOT / 'heroes' / f'custom-{i}.js').exists()]
    (ROOT / 'rift-model-list.js').write_text('window.RiftSkins = ' + json.dumps(ids) + ';\n')
