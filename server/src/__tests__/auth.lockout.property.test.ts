import fc from 'fast-check';

/**
 * **Feature: ofw-shield-connect, Property 46: Account lockout enforcement**
 * **Validates: Requirements 13.4**
 *
 * For any account with 5 consecutive failed login attempts, subsequent login
 * attempts shall be blocked until the lockout period expires.
 */

// Configuration matching auth.service.ts
const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_DURATION_MINUTES = 30;

/**
 * Simulates the account lockout state machine from auth.service.ts
 * This is a pure function that models the lockout behavior for property testing
 */
interface AccountState {
  failedLoginAttempts: number;
  lockedUntil: Date | null;
}

interface LoginAttemptResult {
  success: boolean;
  error?: string;
  newState: AccountState;
}

/**
 * Pure function that simulates the login attempt logic from auth.service.ts
 */
function simulateLoginAttempt(
  state: AccountState,
  isCorrectPin: boolean,
  currentTime: Date
): LoginAttemptResult {
  // Check if account is locked
  if (state.lockedUntil && state.lockedUntil > currentTime) {
    return {
      success: false,
      error: 'ACCOUNT_LOCKED',
      newState: state,
    };
  }

  // Reset lockout if expired
  let currentState = { ...state };
  if (state.lockedUntil && state.lockedUntil <= currentTime) {
    currentState = {
      failedLoginAttempts: 0,
      lockedUntil: null,
    };
  }

  if (!isCorrectPin) {
    const newFailedAttempts = currentState.failedLoginAttempts + 1;

    // Check if should lock account
    if (newFailedAttempts >= MAX_FAILED_ATTEMPTS) {
      const lockoutTime = new Date(currentTime.getTime() + LOCKOUT_DURATION_MINUTES * 60 * 1000);
      return {
        success: false,
        error: 'ACCOUNT_LOCKED',
        newState: {
          failedLoginAttempts: newFailedAttempts,
          lockedUntil: lockoutTime,
        },
      };
    }

    return {
      success: false,
      error: 'INVALID_CREDENTIALS',
      newState: {
        failedLoginAttempts: newFailedAttempts,
        lockedUntil: null,
      },
    };
  }

  // Successful login - reset failed attempts
  return {
    success: true,
    newState: {
      failedLoginAttempts: 0,
      lockedUntil: null,
    },
  };
}

describe('Property 46: Account lockout enforcement', () => {
  // **Feature: ofw-shield-connect, Property 46: Account lockout enforcement**
  // **Validates: Requirements 13.4**

  it('should lock account after exactly 5 consecutive failed attempts', () => {
    fc.assert(
      fc.property(
        fc.date({ min: new Date('2020-01-01'), max: new Date('2030-01-01') }),
        (baseTime) => {
          let state: AccountState = { failedLoginAttempts: 0, lockedUntil: null };

          // Perform exactly 5 failed login attempts
          for (let i = 0; i < MAX_FAILED_ATTEMPTS; i++) {
            const result = simulateLoginAttempt(state, false, baseTime);
            state = result.newState;

            // Before the 5th attempt, account should not be locked
            if (i < MAX_FAILED_ATTEMPTS - 1) {
              if (result.error === 'ACCOUNT_LOCKED') return false;
            }
          }

          // After 5 failed attempts, account should be locked
          return state.lockedUntil !== null && state.lockedUntil > baseTime;
        }
      ),
      { numRuns: 100 }
    );
  });

  it('should block login attempts while account is locked', () => {
    fc.assert(
      fc.property(
        fc.date({ min: new Date('2020-01-01'), max: new Date('2030-01-01') }),
        fc.integer({ min: 1, max: LOCKOUT_DURATION_MINUTES - 1 }),
        (baseTime, minutesAfterLock) => {
          let state: AccountState = { failedLoginAttempts: 0, lockedUntil: null };

          // Lock the account with 5 failed attempts
          for (let i = 0; i < MAX_FAILED_ATTEMPTS; i++) {
            const result = simulateLoginAttempt(state, false, baseTime);
            state = result.newState;
          }

          // Try to login during lockout period (even with correct PIN)
          const duringLockout = new Date(baseTime.getTime() + minutesAfterLock * 60 * 1000);
          const result = simulateLoginAttempt(state, true, duringLockout);

          // Should be blocked
          return result.success === false && result.error === 'ACCOUNT_LOCKED';
        }
      ),
      { numRuns: 100 }
    );
  });

  it('should allow login after lockout period expires', () => {
    fc.assert(
      fc.property(
        fc.date({ min: new Date('2020-01-01'), max: new Date('2030-01-01') }),
        fc.integer({ min: 1, max: 60 }),
        (baseTime, minutesAfterExpiry) => {
          let state: AccountState = { failedLoginAttempts: 0, lockedUntil: null };

          // Lock the account with 5 failed attempts
          for (let i = 0; i < MAX_FAILED_ATTEMPTS; i++) {
            const result = simulateLoginAttempt(state, false, baseTime);
            state = result.newState;
          }

          // Try to login after lockout period expires
          const afterLockout = new Date(
            baseTime.getTime() + (LOCKOUT_DURATION_MINUTES + minutesAfterExpiry) * 60 * 1000
          );
          const result = simulateLoginAttempt(state, true, afterLockout);

          // Should succeed with correct PIN after lockout expires
          return result.success === true && result.newState.failedLoginAttempts === 0;
        }
      ),
      { numRuns: 100 }
    );
  });

  it('should reset failed attempts counter on successful login', () => {
    fc.assert(
      fc.property(
        fc.date({ min: new Date('2020-01-01'), max: new Date('2030-01-01') }),
        fc.integer({ min: 1, max: MAX_FAILED_ATTEMPTS - 1 }),
        (baseTime, failedAttempts) => {
          let state: AccountState = { failedLoginAttempts: 0, lockedUntil: null };

          // Perform some failed attempts (less than lockout threshold)
          for (let i = 0; i < failedAttempts; i++) {
            const result = simulateLoginAttempt(state, false, baseTime);
            state = result.newState;
          }

          // Successful login should reset counter
          const result = simulateLoginAttempt(state, true, baseTime);

          return result.success === true && result.newState.failedLoginAttempts === 0;
        }
      ),
      { numRuns: 100 }
    );
  });

  it('should track failed attempts incrementally up to lockout', () => {
    fc.assert(
      fc.property(
        fc.date({ min: new Date('2020-01-01'), max: new Date('2030-01-01') }),
        fc.integer({ min: 1, max: MAX_FAILED_ATTEMPTS - 1 }),
        (baseTime, numAttempts) => {
          let state: AccountState = { failedLoginAttempts: 0, lockedUntil: null };

          // Perform N failed attempts (less than lockout threshold)
          for (let i = 0; i < numAttempts; i++) {
            const result = simulateLoginAttempt(state, false, baseTime);
            state = result.newState;
          }

          // Failed attempts should equal the number of attempts made
          return state.failedLoginAttempts === numAttempts && state.lockedUntil === null;
        }
      ),
      { numRuns: 100 }
    );
  });

  it('should reset failed attempts after lockout expires and successful login', () => {
    fc.assert(
      fc.property(
        fc.date({ min: new Date('2020-01-01'), max: new Date('2030-01-01') }),
        (baseTime) => {
          let state: AccountState = { failedLoginAttempts: 0, lockedUntil: null };

          // Lock the account
          for (let i = 0; i < MAX_FAILED_ATTEMPTS; i++) {
            const result = simulateLoginAttempt(state, false, baseTime);
            state = result.newState;
          }

          // Wait for lockout to expire
          const afterLockout = new Date(
            baseTime.getTime() + (LOCKOUT_DURATION_MINUTES + 1) * 60 * 1000
          );

          // Login with correct PIN
          const result = simulateLoginAttempt(state, true, afterLockout);

          // State should be fully reset
          return (
            result.success === true &&
            result.newState.failedLoginAttempts === 0 &&
            result.newState.lockedUntil === null
          );
        }
      ),
      { numRuns: 100 }
    );
  });

  it('should allow new lockout cycle after previous lockout expires', () => {
    fc.assert(
      fc.property(
        fc.date({ min: new Date('2020-01-01'), max: new Date('2025-01-01') }),
        (baseTime) => {
          let state: AccountState = { failedLoginAttempts: 0, lockedUntil: null };

          // First lockout cycle
          for (let i = 0; i < MAX_FAILED_ATTEMPTS; i++) {
            const result = simulateLoginAttempt(state, false, baseTime);
            state = result.newState;
          }

          // Wait for lockout to expire
          const afterFirstLockout = new Date(
            baseTime.getTime() + (LOCKOUT_DURATION_MINUTES + 1) * 60 * 1000
          );

          // Second lockout cycle - 5 more failed attempts
          for (let i = 0; i < MAX_FAILED_ATTEMPTS; i++) {
            const result = simulateLoginAttempt(state, false, afterFirstLockout);
            state = result.newState;
          }

          // Should be locked again
          return state.lockedUntil !== null && state.lockedUntil > afterFirstLockout;
        }
      ),
      { numRuns: 100 }
    );
  });
});
