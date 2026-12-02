import React, { useEffect } from 'react';
import { Text } from 'react-native';
import {
  createNavigationContainerRef,
  NavigationContainer,
} from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { act, render, screen } from '@testing-library/react-native';
import { useFontScaleRemount } from '../useFontScaleRemount';

type Params = { First: undefined; Second: undefined };
const Stack = createNativeStackNavigator<Params>();
const ref = createNavigationContainerRef<Params>();
let mounts = 0;

function First() {
  return <Text>Primul</Text>;
}

function Second() {
  useEffect(() => {
    mounts += 1;
  }, []);
  return <Text>Al doilea ecran</Text>;
}

function Navigator({ fontScale }: { fontScale: number }) {
  const remount = useFontScaleRemount(fontScale);
  return (
    <NavigationContainer
      ref={ref}
      key={remount.key}
      initialState={remount.initialState}
      onStateChange={remount.onStateChange}
    >
      <Stack.Navigator>
        <Stack.Screen name="First" component={First} />
        <Stack.Screen name="Second" component={Second} />
      </Stack.Navigator>
    </NavigationContainer>
  );
}

describe('a new system text size (M8 step 9)', () => {
  it('mounts the screens again, where the user was', async () => {
    mounts = 0;
    const view = await render(<Navigator fontScale={1} />);
    await act(async () => ref.navigate('Second'));
    expect(screen.getByText('Al doilea ecran')).toBeOnTheScreen();
    expect(mounts).toBe(1);

    await view.rerender(<Navigator fontScale={1} />);
    expect(mounts).toBe(1);

    await view.rerender(<Navigator fontScale={2} />);
    expect(screen.getByText('Al doilea ecran')).toBeOnTheScreen();
    expect(ref.getCurrentRoute()?.name).toBe('Second');
    expect(mounts).toBe(2);
  });
});
