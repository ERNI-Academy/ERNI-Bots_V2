# redirect

Sends every request to the same path and query on another host (302, never cached). Used to keep the game's and the admin panel's App Service addresses (`ernibots-v2.azurewebsites.net` and `adminpanelernibots-dcgyf4hncxbyf7a2.westeurope-01.azurewebsites.net`) working after the game moves.

- **Settings** on the App Service slot: `TARGET_URL` (for example `https://ernibots.apps.ernidev.com`), startup command `node server.js`.
- **Deploy:** run the `Deploy redirect` workflow by hand. It deploys to the site's `redirect` slot. Swapping that slot in sends the old address to the new host; swapping back undoes it.
