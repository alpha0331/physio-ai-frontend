import { useRef, useEffect } from 'react'
import * as THREE from 'three'

// Helper: builds a "capsule-like" limb segment using a cylinder with sphere
// caps at each end, since THREE.CapsuleGeometry isn't available in r128.
function makeLimbSegment(radiusTop, radiusBottom, length, material) {
  const group = new THREE.Group()

  const cyl = new THREE.Mesh(new THREE.CylinderGeometry(radiusTop, radiusBottom, length, 12), material)
  group.add(cyl)

  const topCap = new THREE.Mesh(new THREE.SphereGeometry(radiusTop, 12, 12), material)
  topCap.position.y = length / 2
  group.add(topCap)

  const bottomCap = new THREE.Mesh(new THREE.SphereGeometry(radiusBottom, 12, 12), material)
  bottomCap.position.y = -length / 2
  group.add(bottomCap)

  return group
}

function ExerciseGuide3D({ exercise }) {
  const mountRef = useRef(null)
  const frameRef = useRef(null)

  useEffect(() => {
    const mount = mountRef.current
    if (!mount) return

    const width = mount.clientWidth
    const height = mount.clientHeight

    const scene = new THREE.Scene()

    const camera = new THREE.PerspectiveCamera(32, width / height, 0.1, 100)
    camera.position.set(0, 1.15, 5.2)
    camera.lookAt(0, 1.0, 0)

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
    renderer.setSize(width, height)
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    mount.innerHTML = ''
    mount.appendChild(renderer.domElement)

    const ambient = new THREE.AmbientLight(0xffffff, 0.75)
    scene.add(ambient)
    const keyLight = new THREE.DirectionalLight(0xffffff, 0.9)
    keyLight.position.set(2.5, 4, 3)
    scene.add(keyLight)
    const fillLight = new THREE.DirectionalLight(0xbfe8dc, 0.35)
    fillLight.position.set(-3, 1, -2)
    scene.add(fillLight)

    // Materials: skin, shirt, shorts, shoes, joints
    const skin = new THREE.MeshStandardMaterial({ color: 0xe6b98c, roughness: 0.7 })
    const shirt = new THREE.MeshStandardMaterial({ color: 0x2f6d63, roughness: 0.6 })
    const shorts = new THREE.MeshStandardMaterial({ color: 0x1f3f3a, roughness: 0.6 })
    const shoes = new THREE.MeshStandardMaterial({ color: 0x14201e, roughness: 0.5 })
    const jointMat = new THREE.MeshStandardMaterial({ color: 0xff6b4a, roughness: 0.5, emissive: 0x552018, emissiveIntensity: 0.3 })

    const root = new THREE.Group()
    scene.add(root)

    // Hip pivot — everything hangs off this for squat depth control
    const hipPivot = new THREE.Group()
    hipPivot.position.set(0, 0.98, 0)
    root.add(hipPivot)

    // Pelvis / shorts block
    const pelvis = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.16, 0.22, 14), shorts)
    pelvis.position.set(0, 0.11, 0)
    hipPivot.add(pelvis)

    // Torso (tapered, shirt colored)
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.19, 0.55, 14), shirt)
    torso.position.set(0, 0.5, 0)
    hipPivot.add(torso)

    // Neck + head
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.08, 10), skin)
    neck.position.set(0, 0.81, 0)
    hipPivot.add(neck)

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.15, 16, 16), skin)
    head.position.set(0, 0.98, 0)
    hipPivot.add(head)

    // --- Legs ---
    function buildLeg(xOffset) {
      const hipJoint = new THREE.Group()
      hipJoint.position.set(xOffset, 0.02, 0)
      hipPivot.add(hipJoint)

      const upperLeg = makeLimbSegment(0.09, 0.075, 0.46, skin)
      upperLeg.position.set(0, -0.23, 0)
      hipJoint.add(upperLeg)

      const kneeJoint = new THREE.Group()
      kneeJoint.position.set(0, -0.46, 0)
      hipJoint.add(kneeJoint)

      const knee = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 10), jointMat)
      kneeJoint.add(knee)

      const lowerLeg = makeLimbSegment(0.07, 0.055, 0.44, skin)
      lowerLeg.position.set(0, -0.22, 0)
      kneeJoint.add(lowerLeg)

      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.06, 0.22), shoes)
      foot.position.set(0, -0.47, 0.06)
      kneeJoint.add(foot)

      return { hipJoint, kneeJoint }
    }
    const leftLeg = buildLeg(-0.1)
    const rightLeg = buildLeg(0.1)

    // --- Arms ---
    function buildArm(xOffset, side) {
      const shoulderJoint = new THREE.Group()
      shoulderJoint.position.set(xOffset, 0.68, 0)
      hipPivot.add(shoulderJoint)

      const shoulder = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 10), skin)
      shoulderJoint.add(shoulder)

      const upperArm = makeLimbSegment(0.055, 0.048, 0.32, skin)
      upperArm.position.set(0, -0.16, 0)
      shoulderJoint.add(upperArm)

      const elbowJoint = new THREE.Group()
      elbowJoint.position.set(0, -0.32, 0)
      shoulderJoint.add(elbowJoint)

      const elbow = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 10), jointMat)
      elbowJoint.add(elbow)

      const lowerArm = makeLimbSegment(0.045, 0.04, 0.3, skin)
      lowerArm.position.set(0, -0.15, 0)
      elbowJoint.add(lowerArm)

      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 10), skin)
      hand.position.set(0, -0.32, 0)
      elbowJoint.add(hand)

      return { shoulderJoint, elbowJoint, side }
    }
    const leftArm = buildArm(-0.24, 'left')
    const rightArm = buildArm(0.24, 'right')

    // Grounding disc
    const disc = new THREE.Mesh(
      new THREE.CircleGeometry(0.6, 32),
      new THREE.MeshBasicMaterial({ color: 0x0a2828, transparent: true, opacity: 0.35 })
    )
    disc.rotation.x = -Math.PI / 2
    scene.add(disc)

    let t = 0

    const animate = () => {
      t += 0.018
      const wave = (Math.sin(t) + 1) / 2 // smooth 0->1->0 loop
      const wave2 = Math.sin(t) // -1 -> 1, for symmetric motions

      // Reset to a natural standing rest pose each frame
      hipPivot.position.y = 0.98
      hipPivot.rotation.x = 0
      leftArm.shoulderJoint.rotation.x = 0.05
      rightArm.shoulderJoint.rotation.x = 0.05
      leftArm.elbowJoint.rotation.x = -0.1
      rightArm.elbowJoint.rotation.x = -0.1
      leftLeg.hipJoint.rotation.x = 0
      rightLeg.hipJoint.rotation.x = 0
      leftLeg.kneeJoint.rotation.x = 0
      rightLeg.kneeJoint.rotation.x = 0

      if (exercise === 'squat') {
        const bend = wave * 1.0
        hipPivot.position.y = 0.98 - wave * 0.32
        hipPivot.rotation.x = bend * 0.18 // slight forward lean
        leftLeg.hipJoint.rotation.x = bend
        rightLeg.hipJoint.rotation.x = bend
        leftLeg.kneeJoint.rotation.x = -bend * 1.5
        rightLeg.kneeJoint.rotation.x = -bend * 1.5
        // Arms reach forward for counterbalance, a natural squat cue
        leftArm.shoulderJoint.rotation.x = -bend * 1.1
        rightArm.shoulderJoint.rotation.x = -bend * 1.1
      } else if (exercise === 'bicep_curl') {
        // Right arm curls; left arm rests naturally at the side
        rightArm.shoulderJoint.rotation.x = -0.1
        rightArm.shoulderJoint.rotation.z = -0.05
        rightArm.elbowJoint.rotation.x = -0.15 - wave * 2.1
        leftArm.shoulderJoint.rotation.x = 0.05
        leftArm.elbowJoint.rotation.x = -0.1
      } else if (exercise === 'arm_raise') {
        // Full overhead raise: from resting at the side, past horizontal, up to overhead
        const raiseAmount = wave * 2.85
        leftArm.shoulderJoint.rotation.x = -raiseAmount
        rightArm.shoulderJoint.rotation.x = -raiseAmount
        // Slight elbow softening near the top, like a real overhead reach
        leftArm.elbowJoint.rotation.x = -0.1 - wave * 0.15
        rightArm.elbowJoint.rotation.x = -0.1 - wave * 0.15
      }

      root.rotation.y = Math.sin(t * 0.22) * 0.4 // slow gentle turntable

      renderer.render(scene, camera)
      frameRef.current = requestAnimationFrame(animate)
    }
    animate()

    const handleResize = () => {
      const w = mount.clientWidth
      const h = mount.clientHeight
      renderer.setSize(w, h)
      camera.aspect = w / h
      camera.updateProjectionMatrix()
    }
    window.addEventListener('resize', handleResize)

    return () => {
      cancelAnimationFrame(frameRef.current)
      window.removeEventListener('resize', handleResize)
      renderer.dispose()
      if (mount) mount.innerHTML = ''
    }
  }, [exercise])

  return <div ref={mountRef} className="guide-3d" />
}

export default ExerciseGuide3D
