import { render, screen } from '@testing-library/react';
import { Users } from 'lucide-react';
import { describe, expect, it } from 'vitest';
import { StatCard } from './StatCard';

describe('StatCard', () => {
  it('renders label, Indian formatted value, description, and optional delta', () => {
    render(
      <StatCard
        label="Total Population"
        value="1,21,08,54,977"
        subValue="121.09 Cr"
        description="Enumerated headcount"
        icon={<Users className="h-4 w-4" />}
        deltaText="+17.70% vs 2001"
        deltaPositive
      />
    );

    expect(screen.getByText('Total Population')).toBeInTheDocument();
    expect(screen.getByText('1,21,08,54,977')).toBeInTheDocument();
    expect(screen.getByText('+17.70% vs 2001')).toBeInTheDocument();
  });
});
