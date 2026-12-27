// Run from the repository root with node --test app/datasets/tests/mapping-area-geojson.test.js
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

// Load the actual browser script without starting the map or its DOM listeners.
const script = join(__dirname, '../../static/js/data-input.js');
const context = { window: {}, document: { addEventListener() {} } };
vm.runInNewContext(readFileSync(script, 'utf8'), context, { filename: script });

function extract(...features) {
    const root = { type: 'FeatureCollection', features };
    // Copy the result out of the browser script's JS realm for deep comparisons.
    return structuredClone(context.extractMappingAreaGeometryFromGeojson(root));
}

const polygon = coordinates => ({ type: 'Polygon', coordinates });
const multi = coordinates => ({ type: 'MultiPolygon', coordinates });
const feature = (geometry, name) => ({ type: 'Feature', geometry, properties: { name } });
const first = [
    [[0, 0], [4, 0], [4, 4], [0, 4], [0, 0]],
    [[1, 1], [1, 2], [2, 2], [2, 1], [1, 1]],
];
const second = [[[5, 0], [6, 0], [6, 1], [5, 0]]];
const third = [[[7, 0], [8, 0], [8, 1], [7, 0]]];

test('combines separate polygon features, preserving holes and the first name', () => {
    const result = extract(feature(polygon(first), 'West'), feature(polygon(second), 'East'));
    assert.deepEqual(result, { geometry: multi([first, second]), nameHint: 'West' });
});

test('keeps every part of a MultiPolygon and subsequent features in order', () => {
    const result = extract(feature(multi([first, second])), feature(polygon(third)));
    assert.deepEqual(result.geometry, multi([first, second, third]));
});

test('skips non-areas and collects nested geometries using the first valid feature name', () => {
    const result = extract(
        feature({ type: 'Point', coordinates: [0, 0] }, 'Ignore'),
        feature(polygon(first), 'Area'),
        feature(null),
        feature({ type: 'GeometryCollection', geometries: [polygon(second), multi([third])] }),
    );
    assert.deepEqual(result, { geometry: multi([first, second, third]), nameHint: 'Area' });
});

test('preserves the geometry type of a single usable feature', () => {
    for (const geometry of [polygon(first), multi([first])]) {
        assert.deepEqual(extract(feature(null), feature(geometry, 'One')), { geometry, nameHint: 'One' });
    }
});

test('returns null when there are no usable polygons', () => {
    assert.equal(extract(), null);
    assert.equal(extract(feature(null), feature(polygon([]))), null);
});
