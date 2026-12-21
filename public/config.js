/* Where the game server runs.
   - Leave it empty ('') if this page is served by server.js itself.
   - On Netlify, put your server's address here, for example:
       window.IMPOSTOR_SERVER = 'https://impostor-server.onrender.com';
   Optional: extra TURN servers for voice chat on strict networks:
       window.IMPOSTOR_ICE = [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'turn:…', username: '…', credential: '…' }];
*/
window.IMPOSTOR_SERVER = window.IMPOSTOR_SERVER || '';
