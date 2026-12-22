import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useLayoutEffect,
  useCallback,
  useRef,
} from 'react';
import { useAuth as useOidcAuth } from 'react-oidc-context';
import { OidcClient } from 'oidc-client-ts';
import { permissionsService, setTokenGetter, setSignOutHandler } from '@services/api';

interface AuthUser {
  id: string;
  email: string;
  name?: string;
  givenName?: string;
  familyName?: string;
}

interface AuthContextType {
  user: AuthUser | null;
  signIn: () => Promise<void>;
  signInWithSSO: () => Promise<void>;
  signUp: () => Promise<void>;
  signOut: () => Promise<void>;
  resetPassword: () => void;
  openAccountConsole: () => void;
  loading: boolean;
  hasServerKeysAccess: boolean;
  isAdmin: boolean;
  refreshPermissions: () => Promise<void>;
}

// Exported for the build-time prerender of the signed-out landing page
// (src/prerender.tsx), which supplies a signed-out value directly.
export const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const oidc = useOidcAuth();
  const [hasServerKeysAccess, setHasServerKeysAccess] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const tokenGetterSet = useRef(false);

  // Derive user from OIDC profile
  const user: AuthUser | null = oidc.user
    ? {
        id: oidc.user.profile.sub,
        email: (oidc.user.profile.email as string) ?? '',
        name: (oidc.user.profile.name as string) ?? undefined,
        givenName: (oidc.user.profile.given_name as string) ?? undefined,
        familyName: (oidc.user.profile.family_name as string) ?? undefined,
      }
    : null;

  const loading = oidc.isLoading;

  // Set up token getter for api.ts and sseService.ts
  useEffect(() => {
    if (!tokenGetterSet.current) {
      setTokenGetter(() => oidc.user?.access_token ?? null);
      tokenGetterSet.current = true;
    }
  }, [oidc.user]);

  // Update the token getter whenever the oidc user changes (session restore, token refresh).
  // A layout effect, because the effects of child components run before the effects of this
  // provider: a child mounted in the same commit as the restored user (a run opened by URL)
  // would otherwise still read the previous getter, which has no token.
  useLayoutEffect(() => {
    setTokenGetter(() => oidc.user?.access_token ?? null);
  }, [oidc.user]);

  // Set up 401 handler to trigger OIDC re-authentication
  useEffect(() => {
    setSignOutHandler(() => {
      oidc.signinRedirect();
    });
  }, [oidc]);

  // Fetch permissions from backend
  const fetchPermissions = useCallback(async () => {
    try {
      const response = await permissionsService.getMyPermissions();
      setHasServerKeysAccess(response.data.use_server_keys);
      setIsAdmin(response.data.is_admin);
    } catch {
      setHasServerKeysAccess(false);
      setIsAdmin(false);
    }
  }, []);

  const refreshPermissions = useCallback(async () => {
    if (user) {
      await fetchPermissions();
    }
  }, [user, fetchPermissions]);

  // Fetch permissions when user changes
  useEffect(() => {
    if (user) {
      fetchPermissions();
    } else {
      setHasServerKeysAccess(false);
      setIsAdmin(false);
    }
  }, [user?.id, fetchPermissions]);

  const signingIn = useRef(false);
  const signIn = useCallback(async () => {
    if (signingIn.current) return;
    signingIn.current = true;
    await oidc.signinRedirect();
  }, [oidc]);

  const signInWithSSO = async () => {
    await oidc.signinRedirect({
      extraQueryParams: { kc_idp_hint: 'microsoft' },
    });
  };

  // Registration is Keycloak's authorize endpoint in its register flavour.
  // Hand-building that URL misses the PKCE parameters this client requires
  // (Keycloak then bounces back with "Missing parameter: code_challenge_method"),
  // so the request is created through a low-level OidcClient whose static
  // metadata points at the registrations endpoint. Its state and code_verifier
  // land in the same session store the provider's callback reads, so the
  // redirect back after registration flows through the normal OIDC callback.
  const signUp = async () => {
    const { authority, client_id, redirect_uri, scope } = oidc.settings;
    const registerClient = new OidcClient({
      authority,
      client_id,
      redirect_uri,
      scope,
      response_type: 'code',
      metadata: {
        issuer: authority,
        authorization_endpoint: `${authority}/protocol/openid-connect/registrations`,
        token_endpoint: `${authority}/protocol/openid-connect/token`,
        jwks_uri: `${authority}/protocol/openid-connect/certs`,
      },
    });
    const { url } = await registerClient.createSigninRequest({});
    window.location.href = url;
  };

  const signOut = async () => {
    await oidc.signoutRedirect({
      post_logout_redirect_uri: window.location.origin + '/',
    });
  };

  const resetPassword = () => {
    const { authority, client_id, redirect_uri } = oidc.settings;
    window.location.href =
      `${authority}/login-actions/reset-credentials` +
      `?client_id=${encodeURIComponent(client_id)}` +
      `&redirect_uri=${encodeURIComponent(redirect_uri)}`;
  };

  const openAccountConsole = () => {
    const { authority } = oidc.settings;
    window.open(`${authority}/account`, '_blank');
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        signIn,
        signInWithSSO,
        signUp,
        signOut,
        resetPassword,
        openAccountConsole,
        loading,
        hasServerKeysAccess,
        isAdmin,
        refreshPermissions,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

// eslint-disable-next-line react-refresh/only-export-components
export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
