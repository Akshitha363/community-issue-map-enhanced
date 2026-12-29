import { canTransitionIssueStatus, getAllowedNextStatuses } from '../../src/utils/transitions';

describe('Issue status transition state machine', () => {
  it('allows sequential forward workflow transitions', () => {
    expect(canTransitionIssueStatus('Open', 'Assigned')).toBe(true);
    expect(canTransitionIssueStatus('Assigned', 'In Progress')).toBe(true);
    expect(canTransitionIssueStatus('In Progress', 'Resolved')).toBe(true);
  });

  it('rejects skipping stages or reversing from Resolved', () => {
    expect(canTransitionIssueStatus('Open', 'In Progress')).toBe(false);
    expect(canTransitionIssueStatus('Open', 'Resolved')).toBe(false);
    expect(canTransitionIssueStatus('Assigned', 'Resolved')).toBe(false);
    expect(canTransitionIssueStatus('Resolved', 'Open')).toBe(false);
    expect(canTransitionIssueStatus('Resolved', 'In Progress')).toBe(false);
    expect(canTransitionIssueStatus('In Progress', 'Open')).toBe(false);
  });

  it('returns accurate allowed next statuses', () => {
    expect(getAllowedNextStatuses('Open')).toEqual(['Assigned']);
    expect(getAllowedNextStatuses('Assigned')).toEqual(['In Progress']);
    expect(getAllowedNextStatuses('In Progress')).toEqual(['Resolved']);
    expect(getAllowedNextStatuses('Resolved')).toEqual([]);
  });
});
