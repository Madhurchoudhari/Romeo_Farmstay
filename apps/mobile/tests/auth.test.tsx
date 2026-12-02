import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import * as SecureStore from 'expo-secure-store';
import { RoleName } from '@romeo/shared';
import { AuthProvider, useAuth } from '../src/auth/AuthContext';
import { mobileApi } from '../src/lib/apiClient';
import { LoginScreen } from '../src/screens/LoginScreen';
import { Text } from 'react-native';

function AuthProbe() {
  const { isAuthenticated, user } = useAuth();
  if (!isAuthenticated) return <LoginScreen />;
  return <Text testID="authed-user">{user?.fullName}</Text>;
}

describe('Mobile Auth & Session Revocation', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('logs in admin and stores refresh token in SecureStore', async () => {
    jest.spyOn(mobileApi, 'login').mockResolvedValue({
      data: {
        accessToken: 'acc_mob_1',
        refreshToken: 'ref_mob_1',
        expiresIn: '15m',
        user: {
          id: 'u1',
          email: 'admin.valley@romeofarmstay.local',
          phone: null,
          fullName: 'Valley Admin',
          roles: [RoleName.FARMHOUSE_ADMIN],
        },
      },
    });
    jest.spyOn(mobileApi, 'getMyFarmhouses').mockResolvedValue({ data: [] });

    render(
      <AuthProvider>
        <AuthProbe />
      </AuthProvider>
    );

    await waitFor(() => expect(screen.getByLabelText('Email')).toBeTruthy());
    fireEvent.changeText(screen.getByLabelText('Email'), 'admin.valley@romeofarmstay.local');
    fireEvent.changeText(screen.getByLabelText('Password'), 'FarmAdmin@123');
    fireEvent.press(screen.getByRole('button', { name: /sign in/i }));

    await waitFor(() => expect(screen.getByTestId('authed-user')).toHaveTextContent('Valley Admin'));
    expect(SecureStore.setItemAsync).toHaveBeenCalledWith('romeo_mobile_refresh_token', 'ref_mob_1');
  });

  it('logs out cleanly when refresh token is revoked (401)', async () => {
    (SecureStore.getItemAsync as jest.Mock).mockImplementation((key: string) =>
      Promise.resolve(key === 'romeo_mobile_refresh_token' ? 'revoked_tok' : null)
    );
    jest.spyOn(mobileApi, 'refresh').mockRejectedValue(new Error('Session revoked'));

    render(
      <AuthProvider>
        <AuthProbe />
      </AuthProvider>
    );

    await waitFor(() => expect(screen.getByRole('button', { name: /sign in/i })).toBeTruthy());
    expect(SecureStore.deleteItemAsync).toHaveBeenCalledWith('romeo_mobile_refresh_token');
  });
});
