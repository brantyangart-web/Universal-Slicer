<img src="branding/universal-slicer.svg" alt="Universal Slicer logo" width="80">

# Universal Slicer

Universal Slicer is a desktop tool for preparing 3D prints. Position and repair meshes, find unsupported islands, and edit supports before slicing in your printer software. A project keeps independent FDM and resin layouts for each model.

- Place models on a face, split meshes, and duplicate selections.
- Generate FDM trees or resin supports and edit individual contacts.
- Preview layers, inspect clearance, and check for unsupported features.
- Export aligned STL files or a multipart Bambu 3MF with separate support settings.

See the [user guide](GUIDE.md) for the tools and [agent guide](Agent.md) for automation. Check the final toolpaths in your printer slicer before printing.

## Run from source

Tested on Windows with Node.js 24 and npm. Run these commands from the repository root.

```sh
npm ci
npm start
```

The first launch may download Electron. The optional sliced-path check uses a local installation of Bambu Studio.

## Development

```sh
npm run build
npm test
npm run test:early
```

The build generates icons and bundles the Electron application in dist. The test suite generates sample geometry locally. The last command runs an Electron smoke test and needs a desktop session.

When reporting a problem, include the app version, print process, layer height, nozzle size if applicable, and steps to reproduce. Please share only models you have permission to redistribute.

## License

Universal Slicer is distributed under the [GNU General Public License version 3](LICENSE) (GPL-3.0-only). Third-party dependencies retain their respective licenses.
