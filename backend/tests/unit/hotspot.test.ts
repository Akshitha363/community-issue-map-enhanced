import { runDbscan, SpatialPoint } from '../../src/services/hotspot.service';

describe('DBSCAN spatial hotspot detection', () => {
  it('groups nearby points into clusters and isolates distant noise points', () => {
    const points: SpatialPoint[] = [
      {
        id: '1',
        issueCode: 'CIM-1',
        title: 'Pothole A',
        category: 'Pothole',
        urgency: 'High',
        status: 'Open',
        areaLabel: 'North Quarter',
        duplicateCount: 2,
        lat: 39.786,
        lng: -89.654
      },
      {
        id: '2',
        issueCode: 'CIM-2',
        title: 'Pothole B',
        category: 'Pothole',
        urgency: 'Critical',
        status: 'Assigned',
        areaLabel: 'North Quarter',
        duplicateCount: 1,
        lat: 39.7868,
        lng: -89.6544
      },
      {
        id: '3',
        issueCode: 'CIM-3',
        title: 'Isolated Lamp',
        category: 'Streetlight',
        urgency: 'Low',
        status: 'Resolved',
        areaLabel: 'Far Westside',
        duplicateCount: 0,
        lat: 39.81,
        lng: -89.70
      }
    ];

    const { clusters, noiseCount } = runDbscan(points, 550, 2);
    expect(clusters).toHaveLength(1);
    expect(noiseCount).toBe(1);
    expect(clusters[0].issueCount).toBe(2);
    expect(clusters[0].weightedReportCount).toBe(5);
    expect(clusters[0].dominantCategory).toBe('Pothole');
    expect(clusters[0].areaLabel).toBe('North Quarter');
    expect(clusters[0].severity).toBe('High');
    expect(clusters[0].highUrgencyCount).toBe(2);
  });

  it('returns zero clusters when no points satisfy minPoints within eps', () => {
    const points: SpatialPoint[] = [
      {
        id: 'a',
        issueCode: 'CIM-A',
        title: 'One',
        category: 'Garbage',
        urgency: 'Low',
        status: 'Open',
        areaLabel: 'Eastside',
        duplicateCount: 0,
        lat: 39.78,
        lng: -89.64
      },
      {
        id: 'b',
        issueCode: 'CIM-B',
        title: 'Two',
        category: 'Garbage',
        urgency: 'Low',
        status: 'Open',
        areaLabel: 'Westside',
        duplicateCount: 0,
        lat: 39.82,
        lng: -89.71
      }
    ];

    const { clusters, noiseCount } = runDbscan(points, 400, 2);
    expect(clusters).toHaveLength(0);
    expect(noiseCount).toBe(2);
  });
});
