import { describe, it, expect } from 'vitest';
import { nameProblem, safeName, cleanPhone, CATEGORIES } from './validation';
import { taskProblem, cleanTask, emptyTask } from './taskForm';

describe('nameProblem', () => {
  it('accepts normal names', () => {
    expect(nameProblem('Priya K')).toBe('');
  });
  it('rejects too short, too long and reserved names', () => {
    expect(nameProblem('A')).not.toBe('');
    expect(nameProblem('x'.repeat(61))).not.toBe('');
    expect(nameProblem('EZTAP Admin')).not.toBe('');
    expect(nameProblem('Support desk')).not.toBe('');
  });
});

describe('safeName', () => {
  it('keeps a valid name and replaces a bad one', () => {
    expect(safeName('Ravi Kumar')).toBe('Ravi Kumar');
    expect(safeName('admin')).toBe('New member');
    expect(safeName('')).toBe('New member');
  });
});

describe('cleanPhone', () => {
  it('normalises Indian mobile numbers', () => {
    expect(cleanPhone('98765 43210')).toBe('9876543210');
    expect(cleanPhone('+91 98765-43210')).toBe('9876543210');
  });
  it('returns empty for empty input and null for invalid', () => {
    expect(cleanPhone('')).toBe('');
    expect(cleanPhone('12345')).toBeNull();
    expect(cleanPhone('1234567890')).toBeNull();
  });
});

describe('taskProblem', () => {
  const good = { ...emptyTask(), title: 'Fix tap', description: 'Kitchen tap is leaking badly.', budget: '500' };
  it('accepts a valid task', () => {
    expect(taskProblem(good)).toBe('');
  });
  it('rejects bad values', () => {
    expect(taskProblem({ ...good, title: 'ab' })).toMatch(/Title/);
    expect(taskProblem({ ...good, description: 'short' })).toMatch(/Description/);
    expect(taskProblem({ ...good, budget: '0' })).toMatch(/Budget/);
    expect(taskProblem({ ...good, budget: '1000000' })).toMatch(/Budget/);
    expect(taskProblem({ ...good, category: 'Nope' })).toMatch(/category/);
    expect(taskProblem({ ...good, city: 'Paris' })).toMatch(/city/);
  });
  it('cleanTask trims text and makes budget a whole number', () => {
    expect(cleanTask({ ...good, title: '  Fix tap  ', budget: '499.6' })).toMatchObject({ title: 'Fix tap', budget: 500 });
    expect(CATEGORIES).toContain(cleanTask(good).category);
  });
});
