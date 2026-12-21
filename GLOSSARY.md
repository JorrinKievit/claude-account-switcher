# Claude Account Switcher

One person keeps several claude.ai logins in one browser and moves between them without signing out and back in.

## Language

**Account**:
One claude.ai login, identified by its email address. Several accounts can be seats in the same organization.
_Avoid_: profile, user, seat

**Organization**:
The claude.ai workspace an account belongs to, such as a Team org. Switching between organizations inside one account is claude.ai's job, not the switcher's.
_Avoid_: org account, workspace account

**Session**:
The proof of a signed-in account that claude.ai keeps in the browser. Logging out on claude.ai ends it for good.
_Avoid_: token, cookie, login

**Saved account**:
An account whose session the switcher holds, so the person can return to it without signing in. Every account signed in on claude.ai becomes one, and it is known by its email.
_Avoid_: stored login, profile

**Active account**:
The saved account whose session claude.ai is using right now.
_Avoid_: current user, selected account

**Switch**:
Making a different saved account the active account. The person never signs in or out to do it.
_Avoid_: log in as, change user
