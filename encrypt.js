const crypto = require('crypto');
const password = 'fikrimsMDL*135';

const keyUtf8 = Buffer.from('mdl9Yfj3m2bP7kL8cQwX6rZnTpD5VsAo', 'utf8');
const ivUtf8  = Buffer.from('0000000000000000', 'utf8');
const keyHex  = Buffer.from('6d646c3959666a336d326250376b4c386351775836725a6e547044355673416f', 'hex');
const ivHex   = Buffer.from('30303030303030303030303030303030', 'hex');
const keyAscii = Buffer.from('mdl9Yfj3m2bP7kL8cQwX6rZnTpD5VsAo', 'ascii');
const ivAscii  = Buffer.from('0000000000000000', 'ascii');

const secretKey = process.env.SSO_SECRET_KEY;
const iv = Buffer.alloc(16, 0);

const cipher = crypto.createCipheriv('aes-256-cbc', secretKey, iv);
let encrypted = cipher.update(password, 'utf8', 'hex');
encrypted += cipher.final('hex');
console.log('BENAR? ', encrypted);

function tryEncrypt(desc, key, iv, encoding = 'utf8') {
    try {
        const cipher = crypto.createCipheriv('aes-256-cbc', key, iv);
        let encrypted = cipher.update(password, encoding, 'hex');
        encrypted += cipher.final('hex');
        console.log(`${desc} [${encoding}] :`, encrypted);
    } catch (e) {
        console.log(`${desc} [${encoding}] : ERROR`, e.message);
    }
}

// Uji kombinasi
tryEncrypt("utf8/utf8", keyUtf8, ivUtf8, 'utf8');
tryEncrypt("hex/hex", keyHex, ivHex, 'utf8');
tryEncrypt("ascii/ascii", keyAscii, ivAscii, 'utf8');
tryEncrypt("utf8/utf8 (latin1)", keyUtf8, ivUtf8, 'latin1');
tryEncrypt("hex/hex (latin1)", keyHex, ivHex, 'latin1');
tryEncrypt("ascii/ascii (latin1)", keyAscii, ivAscii, 'latin1');
tryEncrypt("utf8/utf8 (binary)", keyUtf8, ivUtf8, 'binary');
tryEncrypt("hex/hex (binary)", keyHex, ivHex, 'binary');
tryEncrypt("ascii/ascii (binary)", keyAscii, ivAscii, 'binary');
