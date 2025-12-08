const { createServer } = require('https')
const { parse } = require('url')
const next = require('next')
const fs = require('fs')
const path = require('path')
const os = require('os')
const forge = require('node-forge')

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

// Get primary local IP (preferred for display)
function getPrimaryIP() {
  const nets = os.networkInterfaces()
  
  // Prefer 192.168.x.x addresses
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      if (net.family === 'IPv4' && !net.internal && net.address.startsWith('192.168')) {
        return net.address
      }
    }
  }
  
  // Fallback to any non-internal IPv4
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      if (net.family === 'IPv4' && !net.internal) {
        return net.address
      }
    }
  }
  
  return '127.0.0.1'
}

// Read IP addresses from existing certificate
function getCertificateIPs(certPath) {
  if (!fs.existsSync(certPath)) {
    return []
  }
  
  try {
    const certPem = fs.readFileSync(certPath, 'utf8')
    const cert = forge.pki.certificateFromPem(certPem)
    const ips = []
    
    const altNames = cert.getExtension('subjectAltName')
    if (altNames && altNames.altNames) {
      for (const altName of altNames.altNames) {
        if (altName.type === 7) { // IP address type
          ips.push(altName.ip)
        }
      }
    }
    
    return ips.sort()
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

// Generate SSL certificates using node-forge
function generateCertificates(certsDir, certPath, keyPath) {
  console.log('🔐 Generating SSL certificates for this computer...')
  
  if (!fs.existsSync(certsDir)) {
    fs.mkdirSync(certsDir, { recursive: true })
  }

  try {
    // Get current computer's IPs
    const ips = getLocalIPAddresses()
    
    // Generate key pair
    console.log('   → Generating RSA key pair (2048-bit)...')
    const keys = forge.pki.rsa.generateKeyPair(2048)
    
    // Create certificate
    const cert = forge.pki.createCertificate()
    cert.publicKey = keys.publicKey
    cert.serialNumber = '01' + Date.now().toString()
    cert.validity.notBefore = new Date()
    cert.validity.notAfter = new Date()
    cert.validity.notAfter.setFullYear(cert.validity.notBefore.getFullYear() + 10) // 10 years validity
    
    const attrs = [{
      name: 'commonName',
      value: 'Integra Systems Kiosk Server'
    }, {
      name: 'countryName',
      value: 'AU'
    }, {
      shortName: 'ST',
      value: 'Victoria'
    }, {
      name: 'localityName',
      value: 'Broadmeadows'
    }, {
      name: 'organizationName',
      value: 'Integra Systems'
    }, {
      shortName: 'OU',
      value: 'Manufacturing Operations'
    }]
    
    cert.setSubject(attrs)
    cert.setIssuer(attrs)
    
    // Add extensions
    const altNames = [
      { type: 2, value: 'localhost' },
      { type: 2, value: 'integra-kiosk' }
    ]
    
    // Add all IPs
    for (const ip of ips) {
      altNames.push({ type: 7, ip: ip })
    }
    
    cert.setExtensions([{
      name: 'basicConstraints',
      cA: true
    }, {
      name: 'keyUsage',
      keyCertSign: true,
      digitalSignature: true,
      nonRepudiation: true,
      keyEncipherment: true,
      dataEncipherment: true
    }, {
      name: 'extKeyUsage',
      serverAuth: true,
      clientAuth: true
    }, {
      name: 'subjectAltName',
      altNames: altNames
    }, {
      name: 'subjectKeyIdentifier'
    }])
    
    // Self-sign certificate
    cert.sign(keys.privateKey, forge.md.sha256.create())
    
    // Convert to PEM format
    const certPem = forge.pki.certificateToPem(cert)
    const keyPem = forge.pki.privateKeyToPem(keys.privateKey)
    
    // Delete old certificates
    if (fs.existsSync(certPath)) fs.unlinkSync(certPath)
    if (fs.existsSync(keyPath)) fs.unlinkSync(keyPath)
    
    // Save to files
    fs.writeFileSync(certPath, certPem)
    fs.writeFileSync(keyPath, keyPem)
    
    console.log('   ✅ SSL certificates generated successfully!')
    console.log('   📄 Certificate: ' + certPath)
    console.log('   🔑 Private Key: ' + keyPath)
    console.log('   📍 Valid for IPs: ' + ips.join(', '))
    console.log('   📅 Valid until: ' + cert.validity.notAfter.toLocaleDateString())
    
    return true
  } catch (error) {
    console.error('   ❌ Failed to generate SSL certificates:', error.message)
    return false
  }
}

// Ensure certificates exist and match current IPs
function ensureCertificates() {
  // Use ./certs in the app directory (so it's in the same folder as Server.exe)
  const certsDir = path.join(__dirname, '..', 'certs')
  const certPath = path.join(certsDir, 'server-cert.pem')
  const keyPath = path.join(certsDir, 'server-key.pem')

  // Get current IPs
  const currentIPs = getLocalIPAddresses()
  
  // Check if certificates exist
  const certsExist = fs.existsSync(certPath) && fs.existsSync(keyPath)
  
  if (!certsExist) {
    console.log('📋 No SSL certificates found - generating new ones...')
    generateCertificates(certsDir, certPath, keyPath)
    return { cert: certPath, key: keyPath, certsDir }
  }
  
  // Check if IPs match
  const certIPs = getCertificateIPs(certPath)
  const ipsMatch = arraysMatch(currentIPs, certIPs)
  
  if (!ipsMatch) {
    console.log('🔄 Computer IP address changed - regenerating certificates...')
    console.log('   Old IPs: ' + certIPs.join(', '))
    console.log('   New IPs: ' + currentIPs.join(', '))
    generateCertificates(certsDir, certPath, keyPath)
  } else {
    console.log('✅ Using existing SSL certificates')
    console.log('   📍 Valid for: ' + currentIPs.join(', '))
  }

  return { cert: certPath, key: keyPath, certsDir }
}

console.log('')
console.log('═══════════════════════════════════════════════════════')
console.log('   🚀 IntegraOS Server - Commercial Version')
console.log('═══════════════════════════════════════════════════════')
console.log('')
console.log('Initializing...')
console.log('Port: ' + port)
console.log('Mode: ' + (dev ? 'development' : 'production'))
console.log('')

// Generate or load certificates
let httpsOptions = {}
let certsDir = ''
try {
  const certInfo = ensureCertificates()
  httpsOptions = {
    key: fs.readFileSync(certInfo.key),
    cert: fs.readFileSync(certInfo.cert)
  }
  certsDir = certInfo.certsDir
  console.log('✅ SSL certificates loaded successfully')
  console.log('')
} catch (error) {
  console.error('❌ SSL certificate error:', error.message)
  console.error('❌ WebRTC and HTTPS features will not work!')
  console.log('')
  process.exit(1)
}

const app = next({ dev, hostname, port, dir: __dirname })
const handle = app.getRequestHandler()


console.log('Starting Next.js server...')
console.log('')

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
      const primaryIP = getPrimaryIP()
      
      console.log('═══════════════════════════════════════════════════════')
      console.log('   ✅ IntegraOS Server is RUNNING!')
      console.log('═══════════════════════════════════════════════════════')
      console.log('')
      console.log('📡 Access IntegraOS from:')
      console.log('')
      console.log('   PRIMARY: https://' + primaryIP + ':' + port)
      console.log('')
      if (ips.length > 1) {
        console.log('   Alternative URLs:')
        ips.forEach(ip => {
          if (ip !== primaryIP) {
            console.log('   • https://' + ip + ':' + port)
          }
        })
        console.log('')
      }
      console.log('🔒 HTTPS Security:')
      console.log('   Certificate: ' + certsDir + '/server-cert.pem')
      console.log('')
      console.log('⚠️  To remove browser security warnings:')
      console.log('   → Run "install-certificate.bat" as Administrator')
      console.log('   → This only needs to be done ONCE per kiosk')
      console.log('')
      console.log('📝 Keep this window open while using IntegraOS')
      console.log('═══════════════════════════════════════════════════════')
      console.log('')
   
    })
  })
  .catch((err) => {
    console.error('❌ Failed to start server:', err)
    process.exit(1)
  })