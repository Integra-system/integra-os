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

// Get all local IP addresses for this computer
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
  
  return ips.sort()
}

// Read IP addresses from existing certificate
function getCertificateIPs(certPath) {
  if (!fs.existsSync(certPath)) {
    return []
  }
  
  try {
    const certContent = execSync(`openssl x509 -in "${certPath}" -text -noout`, { encoding: 'utf8' })
    const ipMatches = certContent.match(/IP Address:([0-9.]+)/g)
    
    if (!ipMatches) return []
    
    return ipMatches
      .map(match => match.replace('IP Address:', ''))
      .sort()
  } catch (error) {
    console.log('Could not read certificate IPs:', error.message)
    return []
  }
}

// Check if two IP arrays match
function arraysMatch(arr1, arr2) {
  if (arr1.length !== arr2.length) return false
  for (let i = 0; i < arr1.length; i++) {
    if (arr1[i] !== arr2[i]) return false
  }
  return true
}

// Generate SSL certificates for current computer
function generateCertificates(certsDir, certPath, keyPath) {
  console.log('Generating SSL certificates for this computer...')
  
  if (!fs.existsSync(certsDir)) {
    fs.mkdirSync(certsDir, { recursive: true })
  }

  // Get current computer's IPs
  const ips = getLocalIPAddresses()
  const ipList = ips.map(ip => `IP:${ip}`).join(',')
  const subjectAltName = `DNS:localhost,${ipList}`

  try {
    // Delete old certificates
    if (fs.existsSync(certPath)) fs.unlinkSync(certPath)
    if (fs.existsSync(keyPath)) fs.unlinkSync(keyPath)
    
    execSync(
      `openssl req -x509 -newkey rsa:4096 -keyout "${keyPath}" -out "${certPath}" -days 365 -nodes -subj "/CN=localhost" -addext "subjectAltName=${subjectAltName}"`,
      { stdio: 'inherit' }
    )
    
    console.log('✓ SSL certificates generated successfully!')
    console.log('✓ Certificate valid for IPs:', ips.join(', '))
    return true
  } catch (error) {
    console.error('✗ Failed to generate SSL certificates:', error.message)
    return false
  }
}

// Ensure certificates exist and match current IPs
function ensureCertificates() {
  const userDataPath = process.env.USER_DATA_PATH || path.join(os.homedir(), '.integraos')
  const certsDir = path.join(userDataPath, 'certs')
  const certPath = path.join(certsDir, 'cert.pem')
  const keyPath = path.join(certsDir, 'key.pem')

  // Get current IPs
  const currentIPs = getLocalIPAddresses()
  
  // Check if certificates exist
  const certsExist = fs.existsSync(certPath) && fs.existsSync(keyPath)
  
  if (!certsExist) {
    console.log('No SSL certificates found - generating new ones...')
    generateCertificates(certsDir, certPath, keyPath)
    return { cert: certPath, key: keyPath }
  }
  
  // Check if IPs match
  const certIPs = getCertificateIPs(certPath)
  const ipsMatch = arraysMatch(currentIPs, certIPs)
  
  if (!ipsMatch) {
    console.log('Computer IP address changed - regenerating certificates...')
    console.log('Old IPs:', certIPs.join(', '))
    console.log('New IPs:', currentIPs.join(', '))
    generateCertificates(certsDir, certPath, keyPath)
  } else {
    console.log('✓ Using existing SSL certificates')
    console.log('✓ Certificate valid for:', currentIPs.join(', '))
  }

  return { cert: certPath, key: keyPath }
}

console.log('═══════════════════════════════════════════════')
console.log('   IntegraOS Server - Commercial Version')
console.log('═══════════════════════════════════════════════')
console.log('Initializing...')
console.log('Port:', port)
console.log('Mode:', dev ? 'development' : 'production')
console.log('')

// Generate or load certificates
let httpsOptions = {}
try {
  const { cert, key } = ensureCertificates()
  httpsOptions = {
    key: fs.readFileSync(key),
    cert: fs.readFileSync(cert)
  }
  console.log('✓ SSL certificates loaded successfully')
} catch (error) {
  console.error('✗ SSL certificate error:', error.message)
  console.error('✗ WebRTC and HTTPS features will not work!')
  process.exit(1)
}

const app = next({ dev, hostname, port, dir: __dirname })
const handle = app.getRequestHandler()

console.log('')
console.log('Starting Next.js server...')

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
      
      const ips = getLocalIPAddresses()
      
      console.log('')
      console.log('═══════════════════════════════════════════════')
      console.log('   ✓ IntegraOS Server is RUNNING!')
      console.log('═══════════════════════════════════════════════')
      console.log('')
      console.log('Access server from any computer at:')
      console.log('')
      ips.forEach(ip => {
        console.log(`   🌐  https://${ip}:${port}`)
      })
      console.log('')
      console.log('Keep this window open while using IntegraOS')
      console.log('═══════════════════════════════════════════════')
    })
  })
  .catch((err) => {
    console.error('Failed to start server:', err)
    process.exit(1)
  })