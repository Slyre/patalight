import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { defineConfig, type Plugin } from 'vite';

/**
 * Le service hors connexion (src/service/sw.js) est écrit après la construction : sa VERSION est l'empreinte
 * de tous les fichiers construits, et FICHIERS leur liste à mettre de côté à l'installation. Une mise à jour
 * du jeu change l'empreinte : la nouvelle version s'installe complète, sans mêler ses images à l'ancienne.
 */
function serviceHorsConnexion(): Plugin {
  let sortie = 'dist';
  return {
    name: 'patalight-service',
    apply: 'build',
    configResolved(c) {
      sortie = c.build.outDir.startsWith('/') ? c.build.outDir : join(c.root, c.build.outDir);
    },
    closeBundle() {
      const fichiers: string[] = [];
      const parcourir = (d: string) => {
        for (const n of readdirSync(d).sort()) {
          const p = join(d, n);
          if (statSync(p).isDirectory()) parcourir(p);
          else if (n !== 'sw.js') fichiers.push(p);
        }
      };
      parcourir(sortie);
      const h = createHash('sha256');
      for (const f of fichiers) h.update(relative(sortie, f)).update(readFileSync(f));
      const liste = ['./', ...fichiers.map((f) => './' + relative(sortie, f).split(sep).join('/'))];
      const modele = readFileSync(join(__dirname, 'src/service/sw.js'), 'utf8');
      writeFileSync(join(sortie, 'sw.js'), modele.replace('__VERSION__', h.digest('hex').slice(0, 12)).replace('__FICHIERS__', JSON.stringify(liste)));
    },
  };
}

export default defineConfig({
  // chemins relatifs : le jeu construit se pose sur n'importe quel hébergement statique
  base: './',
  plugins: [serviceHorsConnexion()],
  build: {
    target: 'es2022',
    // Phaser pèse plus d'un mégaoctet à lui seul : l'avertissement de taille n'apprend rien
    chunkSizeWarningLimit: 2500,
  },
});
