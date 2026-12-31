import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '../..');
const initialStateDirectory = join(root, 'app/initializers');

test('todo initializer do app exporta initialize no default export', () => {
    const files = readdirSync(initialStateDirectory).filter((file) => file.endsWith('.js'));
    assert.ok(files.length > 0, 'nenhum initializer encontrado');

    for (const file of files) {
        const source = readFileSync(join(initialStateDirectory, file), 'utf8');
        const match = source.match(/export\s+default\s*\{([\s\S]*?)\}\s*;?/);
        assert.ok(match, `${file}: default export objeto esperado`);
        assert.match(
            match[1],
            /\binitialize\b/,
            `${file}: default export sem initialize (o Ember chama initializer.initialize(app) em runInitializers)`
        );
    }
});
