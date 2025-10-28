import { NextResponse } from "next/server"
import { promises as fs } from "fs"
import path from "path"

const DATA_DIR = path.join(process.cwd(), "data")
const NOTIFICATIONS_FILE = path.join(DATA_DIR, "notifications.json")

interface Notification {
  id: string
  deviceId: string
  from_device: string
  type: string
  title: string
  message?: string
  data?: any
  read: boolean
  timestamp: number
}

async function ensureDataDir() {
  try {
    await fs.mkdir(DATA_DIR, { recursive: true })
  } catch (error) {}
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ deviceId: string }> }
) {
  const { deviceId } = await params
  
  try {
    const { searchParams } = new URL(request.url)
    const unreadOnly = searchParams.get("unreadOnly") === "true"

    await ensureDataDir()

    let notifications: Notification[] = []
    try {
      const data = await fs.readFile(NOTIFICATIONS_FILE, "utf-8")
      notifications = JSON.parse(data)
    } catch (error) {
      return NextResponse.json([])
    }

    let filtered = notifications.filter((n) => n.deviceId === deviceId)

    if (unreadOnly) {
      filtered = filtered.filter((n) => !n.read)
    }

    return NextResponse.json(filtered)
  } catch (error) {
    console.error("[v0] [API] Error getting notifications:", error)
    return NextResponse.json([])
  }
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ deviceId: string }> }
) {
  const { deviceId: notificationId } = await params
  
  try {
    await ensureDataDir()

    let notifications: Notification[] = []
    try {
      const data = await fs.readFile(NOTIFICATIONS_FILE, "utf-8")
      notifications = JSON.parse(data)
    } catch (error) {
      return NextResponse.json({ success: false }, { status: 404 })
    }

    notifications = notifications.map((n) =>
      n.id === notificationId ? { ...n, read: true } : n
    )

    await fs.writeFile(NOTIFICATIONS_FILE, JSON.stringify(notifications, null, 2))

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("[v0] [API] Error marking notification as read:", error)
    return NextResponse.json({ success: false }, { status: 500 })
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ deviceId: string }> }
) {
  const { deviceId: notificationId } = await params
  
  try {
    await ensureDataDir()

    let notifications: Notification[] = []
    try {
      const data = await fs.readFile(NOTIFICATIONS_FILE, "utf-8")
      notifications = JSON.parse(data)
    } catch (error) {
      return NextResponse.json({ success: false }, { status: 404 })
    }

    notifications = notifications.filter((n) => n.id !== notificationId)

    await fs.writeFile(NOTIFICATIONS_FILE, JSON.stringify(notifications, null, 2))

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("[v0] [API] Error deleting notification:", error)
    return NextResponse.json({ success: false }, { status: 500 })
  }
}
