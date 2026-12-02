import { fileURLToPath } from 'node:url';
import vue from '@vitejs/plugin-vue';
import { defineConfig } from 'vite';
import dts from 'vite-plugin-dts';

const root = fileURLToPath(new URL('.', import.meta.url));

function stripComments(content: string): string {
  content = content.replace(/\/\*[\s\S]*?\*\//g, '');
  content = content.replace(/\/\/[^\n]*/g, '');
  return content;
}

function mergeImports(content: string): string {
  const importRe =
    /^import\s+(type\s+)?\{([^}]*)\}\s+from\s+(['"][^'"]+['"])\s*;?\s*$/;
  const lines = content.split('\n');

  const groups = new Map<
    string,
    { kind: string; module: string; names: Set<string>; indices: number[] }
  >();
  lines.forEach((line, i) => {
    const m = line.trim().match(importRe);
    if (!m) return;
    const kind = m[1] ? 'type ' : '';
    const module = m[3];
    const key = kind + module;
    if (!groups.has(key)) {
      groups.set(key, { kind, module, names: new Set<string>(), indices: [] });
    }
    const g = groups.get(key)!;
    m[2]
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .forEach((n) => {
        g.names.add(n);
      });
    g.indices.push(i);
  });

  const mergedLine = new Map<string, string>();
  for (const [key, g] of groups) {
    if (g.indices.length > 1) {
      const spec = [...g.names].join(', ');
      mergedLine.set(key, `import ${g.kind}{ ${spec} } from ${g.module};`);
    }
  }

  const out: string[] = [];
  const seen = new Set<string>();
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const m = line.trim().match(importRe);
    if (m) {
      const key = (m[1] ? 'type ' : '') + m[3];
      if (mergedLine.has(key)) {
        if (seen.has(key)) continue;
        seen.add(key);
        out.push(mergedLine.get(key)!);
        continue;
      }
    }
    out.push(line);
  }
  return out.join('\n');
}

function cleanDts(content: string): string {
  let c = stripComments(content);
  c = mergeImports(c);
  c = c.replace(/[ \t]+$/gm, '');
  c = c.replace(/\n{2,}/g, '\n');
  return c;
}

export default defineConfig({
  plugins: [
    vue(),
    dts({
      processor: 'vue',
      tsconfigPath: './tsconfig.json',
      entryRoot: 'src',
      entries: {
        schemaForm: 'src/index.ts',
      },
      outDirs: 'dist',
      bundleTypes: true,
      insertTypesEntry: true,
      staticImport: true,
      beforeWriteFile: (filePath, content) => {
        if (filePath.endsWith('.d.ts')) {
          return { filePath, content: cleanDts(content) };
        }
        return;
      },
    }),
  ],
  build: {
    lib: {
      entry: `${root}src/index.ts`,
      formats: ['es', 'cjs'],
      fileName: (format) => `schemaForm.${format}.js`,
    },
    rollupOptions: {
      external: ['vue'],
      output: {
        // Vite disables whitespace minification for ES library output by
        // default to keep /*#__PURE__*/ annotations. Enable full Oxc
        // minification and preserve the annotations explicitly, otherwise
        // consumers lose tree-shaking for partially imported modules.
        minify: true,
        comments: { annotation: true },
      },
    },
    sourcemap: false,
  },
});
