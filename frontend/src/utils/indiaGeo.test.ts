import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

interface GeoFeature {
  type: 'Feature';
  properties: { ST_NM?: string; state_name?: string };
  geometry: {
    type: 'Polygon' | 'MultiPolygon';
    coordinates: number[][][] | number[][][][];
  };
}

describe('Complete India GeoJSON dataset validation', () => {
  const geoPath = path.resolve(process.cwd(), 'public/geo/india_states.geojson');
  const raw = JSON.parse(fs.readFileSync(geoPath, 'utf-8')) as {
    type: string;
    features: GeoFeature[];
  };

  it('contains all 36 Indian States and Union Territories', () => {
    expect(raw.type).toBe('FeatureCollection');
    expect(raw.features.length).toBe(36);
    const names = raw.features.map((f) => f.properties.state_name || f.properties.ST_NM);
    expect(names).toContain('Ladakh');
    expect(names).toContain('Jammu & Kashmir');
    expect(names).toContain('Arunachal Pradesh');
    expect(names).toContain('Andaman & Nicobar Islands');
    expect(names).toContain('Lakshadweep');
    expect(names).toContain('Telangana');
    expect(names).toContain('Gujarat');
    expect(names).toContain('Tamil Nadu');
  });

  it('has valid non-empty geometries and preserves MultiPolygon islands', () => {
    let minLon = 999;
    let maxLon = -999;
    let minLat = 999;
    let maxLat = -999;

    for (const feat of raw.features) {
      expect(['Polygon', 'MultiPolygon']).toContain(feat.geometry.type);
      expect(feat.geometry.coordinates.length).toBeGreaterThan(0);

      const rings: number[][][] =
        feat.geometry.type === 'Polygon'
          ? (feat.geometry.coordinates as number[][][])
          : (feat.geometry.coordinates as number[][][][]).flat();

      for (const ring of rings) {
        expect(ring.length).toBeGreaterThanOrEqual(4);
        for (const pt of ring) {
          minLon = Math.min(minLon, pt[0]);
          maxLon = Math.max(maxLon, pt[0]);
          minLat = Math.min(minLat, pt[1]);
          maxLat = Math.max(maxLat, pt[1]);
        }
      }
    }

    // Complete India extent: 6.75N (Andaman/Nicobar) to 37.08N (Ladakh), 68.09E (Gujarat) to 97.41E (Arunachal)
    expect(minLat).toBeLessThan(6.85);
    expect(maxLat).toBeGreaterThan(37.0);
    expect(minLon).toBeLessThan(68.2);
    expect(maxLon).toBeGreaterThan(97.3);

    const andaman = raw.features.find(
      (f) => f.properties.state_name === 'Andaman & Nicobar Islands'
    );
    expect(andaman?.geometry.type).toBe('MultiPolygon');
    expect(andaman?.geometry.coordinates.length).toBeGreaterThan(20);
  });
});
