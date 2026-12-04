import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import RoleList from './RoleList.jsx';

describe('RoleList', () => {
  const roles = [
    { id: 'hunter', name: 'Hunter', copies: 1 },
    { id: 'doctor', name: 'Doctor', copies: 2 },
  ];

  it('lists each role with its copy count', () => {
    render(<RoleList roles={roles} />);
    const items = screen.getAllByRole('listitem');
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveTextContent('Hunter');
    expect(items[0]).toHaveTextContent('×1');
    expect(items[1]).toHaveTextContent('Doctor');
    expect(items[1]).toHaveTextContent('×2');
  });

  it('always notes that everyone else is a Civilian', () => {
    render(<RoleList roles={[]} />);
    expect(screen.queryAllByRole('listitem')).toHaveLength(0);
    expect(screen.getByText('Everyone else starts as a Civilian.')).toBeInTheDocument();
  });
});
