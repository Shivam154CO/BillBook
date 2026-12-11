import { loadData, saveData, emptyData } from './store';
import { AppData } from './types';

const SECURITY_KEY = 'billbook_security';

export interface SecuritySettings {
  pinEnabled: boolean;
  pinHash: string;
  biometricEnabled: boolean;
  secretKeyEnabled: boolean;
  secretKeyHash: string;
  failedAttempts: number;
  lockoutUntil: number;
}

export const defaultSecurity: SecuritySettings = {
  pinEnabled: false,
  pinHash: '',
  biometricEnabled: false,
  secretKeyEnabled: false,
  secretKeyHash: '',
  failedAttempts: 0,
  lockoutUntil: 0,
};

async function getSecurity(): Promise<SecuritySettings> {
  try {
    const data = await loadData();
    return data.security || defaultSecurity;
  } catch {
    return defaultSecurity;
  }
}

async function saveSecurity(security: SecuritySettings): Promise<void> {
  try {
    const data = await loadData();
    data.security = security;
    await saveData(data);
  } catch (e) {
    console.error('Failed to save security:', e);
  }
}

function hashPin(pin: string): string {
  let hash = 0;
  for (let i = 0; i < pin.length; i++) {
    const char = pin.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash;
  }
  return hash.toString(36);
}

export async function setPin(pin: string): Promise<void> {
  const security = await getSecurity();
  security.pinEnabled = true;
  security.pinHash = hashPin(pin);
  security.failedAttempts = 0;
  security.lockoutUntil = 0;
  await saveSecurity(security);
}

export async function verifyPin(pin: string): Promise<{ success: boolean; lockoutMs?: number }> {
  const security = await getSecurity();
  
  if (security.lockoutUntil > Date.now()) {
    return { success: false, lockoutMs: security.lockoutUntil - Date.now() };
  }
  
  const success = hashPin(pin) === security.pinHash;
  
  if (success) {
    security.failedAttempts = 0;
    security.lockoutUntil = 0;
  } else {
    security.failedAttempts += 1;
    if (security.failedAttempts >= 5) {
      security.lockoutUntil = Date.now() + 30 * 60 * 1000;
    }
  }
  await saveSecurity(security);
  
  return { success, lockoutMs: security.lockoutUntil > Date.now() ? security.lockoutUntil - Date.now() : undefined };
}

export async function disablePin(): Promise<void> {
  const security = await getSecurity();
  security.pinEnabled = false;
  security.pinHash = '';
  security.biometricEnabled = false;
  await saveSecurity(security);
}

export async function setSecretKey(secret: string): Promise<void> {
  const security = await getSecurity();
  security.secretKeyEnabled = true;
  security.secretKeyHash = hashPin(secret);
  await saveSecurity(security);
}

export async function verifySecretKey(secret: string): Promise<boolean> {
  const security = await getSecurity();
  return hashPin(secret) === security.secretKeyHash;
}

export async function isPinEnabled(): Promise<boolean> {
  const security = await getSecurity();
  return security.pinEnabled;
}

export async function isBiometricEnabled(): Promise<boolean> {
  const security = await getSecurity();
  return security.biometricEnabled;
}

export async function isSecretKeyEnabled(): Promise<boolean> {
  const security = await getSecurity();
  return security.secretKeyEnabled;
}

export async function getLockoutInfo(): Promise<{ isLocked: boolean; remainingMs: number }> {
  const security = await getSecurity();
  const isLocked = security.lockoutUntil > Date.now();
  return { isLocked, remainingMs: isLocked ? security.lockoutUntil - Date.now() : 0 };
}

export async function checkAppLock(): Promise<{ locked: boolean; reason?: string }> {
  const security = await getSecurity();
  const { isLocked, remainingMs } = await getLockoutInfo();
  
  if (isLocked) {
    const mins = Math.ceil(remainingMs / 60000);
    return { locked: true, reason: `Too many failed attempts. Try again in ${mins} minute(s).` };
  }
  
  if (security.pinEnabled || security.secretKeyEnabled) {
    return { locked: true, reason: 'Enter PIN or secret key to unlock' };
  }
  
  return { locked: false };
}

export async function unlockWithBiometric(): Promise<boolean> {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const LocalAuthentication = require('expo-local-authentication');
    if (!LocalAuthentication) return false;
    
    const hasHardware = await LocalAuthentication.hasHardwareAsync();
    const isEnrolled = await LocalAuthentication.isEnrolledAsync();
    
    if (!hasHardware || !isEnrolled) return false;
    
    const result = await LocalAuthentication.authenticateAsync({
      promptMessage: 'Unlock BillBook',
      fallbackLabel: 'Use PIN',
      cancelLabel: 'Cancel',
    });
    
    return result.success;
  } catch {
    return false;
  }
}