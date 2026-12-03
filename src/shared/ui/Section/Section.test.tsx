import React from 'react';
import { Text } from 'react-native';
import { render, screen } from '@testing-library/react-native';
import { Section } from './Section';

it('announces its title as a header over its content', async () => {
  await render(
    <Section title="Voce">
      <Text>rând</Text>
    </Section>,
  );
  expect(screen.getByRole('header', { name: 'Voce' })).toBeOnTheScreen();
  expect(screen.getByText('rând')).toBeOnTheScreen();
});
