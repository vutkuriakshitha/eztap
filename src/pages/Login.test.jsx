import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';

const login = vi.fn();
vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({ login, signInWithGoogle: vi.fn() }),
}));

const { default: Login } = await import('./Login');

describe('Login', () => {
  it('shows a friendly message for a wrong password', async () => {
    login.mockRejectedValueOnce(Object.assign(new Error('x'), { code: 'auth/invalid-credential' }));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    render(<MemoryRouter><Login /></MemoryRouter>);
    await userEvent.type(screen.getByLabelText('Email'), 'a@b.com');
    await userEvent.type(screen.getByLabelText('Password'), 'wrongpass');
    await userEvent.click(screen.getByRole('button', { name: 'Log in' }));
    expect(await screen.findByText('Incorrect email or password.')).toBeInTheDocument();
    expect(login).toHaveBeenCalledWith('a@b.com', 'wrongpass');
  });
});
