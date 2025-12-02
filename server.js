const { createServer } = require('https')  // ← Changed to HTTPS
const { parse } = require('url')
const next = require('next')
const fs = require('fs')
const path = require('path')

const dev = false
const hostname = '0.0.0.0'
const port = parseInt(process.env.PORT || '3443', 10)

// Load SSL certificates
const certPath = path.join(__dirname, '..', 'certs', 'cert.pem')
const keyPath = path.join(__dirname, '..', 'certs', 'key.pem')

let httpsOptions = {}

if (fs.existsSync(certPath) && fs.existsSync(keyPath)) {
  httpsOptions = {
    key: fs.readFileSync(keyPath),
    cert: fs.readFileSync(certPath)
  }
  console.log('Using SSL certificates')
} else {
  console.error('SSL certificates not found! WebRTC will not work!')
}

console.log('Initializing Next.js...')
console.log('Port: ' + port)
console.log('Mode: ' + (dev ? 'development' : 'production'))

const app = next({ dev, hostname, port, dir: __dirname })
const handle = app.getRequestHandler()

app.prepare()
  .then(() => {
    createServer(httpsOptions, async (req, res) => {
      try {
        const parsedUrl = parse(req.url, true)
        await handle(req, res, parsedUrl)
      } catch (err) {
        console.error('Request error:', req.url, err)
        res.statusCode = 500
        res.end('Internal server error')
      }
    }).listen(port, hostname, (err) => {
      if (err) throw err
      console.log('IntegraOS ready on https://' + hostname + ':' + port)
    })
  })
  .catch((err) => {
    console.error('Failed to start server:', err)
    process.exit(1)
  })