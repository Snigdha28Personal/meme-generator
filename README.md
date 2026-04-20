# Meme Generator

A simple meme generator built with **Vite + TypeScript**. Choose a template image, add multiple draggable text blocks, customize text color and size, and download your meme as a PNG.

## Features

- Pick from built-in templates (served from the `Assets/` folder)
- Upload your own image template
- Add **multiple** text blocks
- Drag text blocks to reposition them on the image
- Per-text-block **color** (with a black outline for readability)
- Resizable text
- Download as **PNG**

## Getting started

### Install

```bash
npm install
```

### Run locally

```bash
npm run dev
```

Then open the local URL shown in the terminal.

### Build

```bash
npm run build
```

## Project structure

- `index.html`: Main HTML page and UI layout.
- `src/main.ts`: App logic (canvas rendering, text layers, dragging, template selection, download).
- `src/style.css`: Styling (black/orange theme and layout).
- `Assets/`: Built-in meme template images (served by Vite as static public files).
- `vite.config.ts`: Vite config. Uses `publicDir: "Assets"` so templates are accessible at paths like `/Monkey-Puppet.jpg`.
- `tsconfig.json`: TypeScript configuration.
- `package.json`: Scripts and dev dependencies.

## Notes

- The exported image is rendered from the canvas and is not dependent on your screen size.
- If you add new files to `Assets/`, update the built-in template list in `src/main.ts` (the `BUILTIN_TEMPLATES` array) to show them in the picker.

