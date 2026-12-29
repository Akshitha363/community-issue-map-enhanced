import { createGeoPoint, generalizeCoordinates, sanitizePublicAreaLabel } from '../../src/utils/geo';

describe('Geo & Location Privacy utilities', () => {
  it('creates GeoJSON Point with [longitude, latitude] ordering', () => {
    const point = createGeoPoint(39.7817, -89.6501);
    expect(point.type).toBe('Point');
    expect(point.coordinates).toEqual([-89.6501, 39.7817]);
  });

  it('generalizes exact coordinates and does not expose precise input location', () => {
    const exactLat = 39.786412;
    const exactLng = -89.654237;
    const result = generalizeCoordinates(exactLat, exactLng, false);

    expect(result.approximateRadiusMeters).toBe(250);
    expect(result.point.type).toBe('Point');
    expect(result.point.coordinates[0]).not.toBe(exactLng);
    expect(result.point.coordinates[1]).not.toBe(exactLat);
  });

  it('applies wider masking radius for sensitive locations', () => {
    const std = generalizeCoordinates(39.7817, -89.6501, false);
    const sens = generalizeCoordinates(39.7817, -89.6501, true);
    expect(sens.approximateRadiusMeters).toBeGreaterThan(std.approximateRadiusMeters);
    expect(sens.approximateRadiusMeters).toBe(450);
  });

  it('strips leading street numbers from sensitive area labels', () => {
    expect(sanitizePublicAreaLabel('142 Oak Street', true)).toBe('Oak Street (generalized zone)');
    expect(sanitizePublicAreaLabel('Elm Ave & 4th St', false)).toBe('Elm Ave & 4th St');
  });
});
