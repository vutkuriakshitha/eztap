import { describe, it, expect, vi } from 'vitest';
import { useState } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import TaskFields from './TaskFields';
import Badges, { trustScore } from './Badges';
import ErrorBoundary from './ErrorBoundary';
import NotFound from '../pages/NotFound';
import { emptyTask } from '../lib/taskForm';

describe('TaskFields', () => {
  it('updates the form as the user types', async () => {
    function Harness() {
      const [v, setV] = useState(emptyTask());
      return <><TaskFields value={v} onChange={setV} /><output>{v.title}|{v.city}</output></>;
    }
    render(<Harness />);
    await userEvent.type(screen.getByLabelText('Task title'), 'Fix tap');
    await userEvent.selectOptions(screen.getByLabelText('City'), 'Mumbai');
    expect(screen.getByText('Fix tap|Mumbai')).toBeInTheDocument();
  });
});

describe('Badges', () => {
  it('shows the right badges', () => {
    render(<Badges trusted verified vouchCount={2} />);
    expect(screen.getByText('★ Trusted')).toBeInTheDocument();
    expect(screen.getByText('✔ Verified')).toBeInTheDocument();
    expect(screen.getByText(/Community trusted/)).toBeInTheDocument();
  });
  it('ranks trusted helpers first', () => {
    expect(trustScore({ trusted: true })).toBeGreaterThan(trustScore({ verified: true, vouchCount: 2 }));
  });
});

describe('ErrorBoundary', () => {
  it('shows a friendly message when a page crashes', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const Boom = () => { throw new Error('boom'); };
    render(<ErrorBoundary><Boom /></ErrorBoundary>);
    expect(screen.getByText('Something went wrong')).toBeInTheDocument();
    spy.mockRestore();
  });
});

describe('NotFound', () => {
  it('links back home', () => {
    render(<MemoryRouter><NotFound /></MemoryRouter>);
    expect(screen.getByRole('link', { name: 'Go home' })).toHaveAttribute('href', '/');
  });
});

describe('TrustLevel', () => {
  it('counts the checks a helper has passed', async () => {
    const { default: TrustLevel } = await import('./TrustLevel');
    render(<TrustLevel profile={{ verified: true, phoneVerified: true }} vouchCount={2} />);
    expect(screen.getByText('3 of 5 checks done')).toBeInTheDocument();
  });
  it('a suspended account shows only the suspended badge', () => {
    render(<Badges trusted verified suspended />);
    expect(screen.getByText('⛔ Suspended')).toBeInTheDocument();
    expect(screen.queryByText('★ Trusted')).toBeNull();
  });
});
