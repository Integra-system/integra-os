const { createServer } = require('https')
const { parse } = require('url')
const next = require('next')
const fs = require('fs')
const path = require('path')
const { execSync } = require('child_process')
const os = require('os')

const dev = false
const hostname = '0.0.0.0'
const port = parseInt(process.env.PORT || '3443', 10)

// Get all local IP addresses
function getLocalIPAddresses() {
  const ips = ['127.0.0.1']
  const nets = os.networkInterfaces()
  
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      if (net.family === 'IPv4' && !net.internal) {
        ips.push(net.address)
      }
    }
  }
  
  return ips
}

// Generate SSL certificates if they don't exist
function ensureCertificates() {
  const userDataPath = process.env.USER_DATA_PATH || path.join(os.homedir(), '.integraos')
  const certsDir = path.join(userDataPath, 'certs')
  const certPath = path.join(certsDir, 'cert.pem')
  const keyPath = path.join(certsDir, 'key.pem')

  if (fs.existsSync(certPath) && fs.existsSync(keyPath)) {
    console.log('Using existing SSL certificates')
    return { cert: certPath, key: keyPath }
  }

  console.log('Generating SSL certificates...')
  
  if (!fs.existsSync(certsDir)) {
    fs.mkdirSync(certsDir, { recursive: true })
  }

  // Get all IPs for certificate
  const ips = getLocalIPAddresses()
  const ipList = ips.map(ip => `IP:${ip}`).join(',')
  const subjectAltName = `DNS:localhost,${ipList}`

  try {
    execSync(
      `openssl req -x509 -newkey rsa:4096 -keyout "${keyPath}" -out "${certPath}" -days 365 -nodes -subj "/CN=localhost" -addext "subjectAltName=${subjectAltName}"`,
      { stdio: 'inherit' }
    )
    console.log('SSL certificates generated successfully')
    console.log('Certificate includes IPs:', ips.join(', '))
  } catch (error) {
    console.error('Failed to generate SSL certificates:', error.message)
    throw error
  }

  return { cert: certPath, key: keyPath }
}

console.log('Initializing Next.js...')
console.log('Port: ' + port)
console.log('Mode: ' + (dev ? 'development' : 'production'))

// Generate or load certificates
let httpsOptions = {}
try {
  const { cert, key } = ensureCertificates()
  httpsOptions = {
    key: fs.readFileSync(key),
    cert: fs.readFileSync(cert)
  }
  console.log('SSL certificates loaded')
} catch (error) {
  console.error('SSL certificate error:', error.message)
  console.error('WebRTC and HTTPS features will not work!')
}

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
      const ips = getLocalIPAddresses()
      console.log('Access server at:')
      ips.forEach(ip => console.log(`  https://${ip}:${port}`))
    })
  })
  .catch((err) => {
    console.error('Failed to start server:', err)
    process.exit(1)
  })