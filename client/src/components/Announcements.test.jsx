import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import Announcements from './Announcements.jsx';

describe('Announcements', () => {
  it('renders nothing without items', () => {
    const { container } = render(<Announcements />);
    expect(container).toBeEmptyDOMElement();
  });

  it('renders nothing for an empty list', () => {
    const { container } = render(<Announcements items={[]} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('renders one status line per announcement', () => {
    render(
      <Announcements
        items={[
          { kind: 'kicked', text: 'Ava was kicked.' },
          { kind: 'left', text: 'Bo left the game.' },
        ]}
      />,
    );
    const lines = screen.getAllByRole('status');
    expect(lines).toHaveLength(2);
    expect(lines[0]).toHaveTextContent('Ava was kicked.');
    expect(lines[1]).toHaveTextContent('Bo left the game.');
  });
});
