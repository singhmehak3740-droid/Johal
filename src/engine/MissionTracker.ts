import {
  FlightOpsState,
  FlightTelemetry,
  LiveMissionStatus,
  MissionObjectiveProgress,
  MissionSpec,
} from '../types/simulator';

export class MissionTracker {
  private mission: MissionSpec | null = null;
  private completedIds = new Set<string>();
  private turnAccumDeg = 0;
  private lastHeadingDeg: number | null = null;
  private bankHoldSec = 0;
  private climbedTarget = false;
  private departedRunway = false;

  public configure(mission: MissionSpec | null): void {
    this.mission = mission;
    this.completedIds.clear();
    this.turnAccumDeg = 0;
    this.lastHeadingDeg = null;
    this.bankHoldSec = 0;
    this.climbedTarget = false;
    this.departedRunway = false;
  }

  public update(dt: number, telemetry: FlightTelemetry, ops?: FlightOpsState): void {
    if (!this.mission) return;

    if (!telemetry.onGround && telemetry.aglFt >= 25) {
      this.departedRunway = true;
    }
    if (telemetry.altitudeFt >= this.mission.targetAltitudeFt && !telemetry.onGround) {
      this.climbedTarget = true;
    }

    if (!telemetry.onGround) {
      if (this.lastHeadingDeg !== null) {
        let delta = telemetry.headingDeg - this.lastHeadingDeg;
        if (delta > 180) delta -= 360;
        if (delta < -180) delta += 360;
        this.turnAccumDeg += Math.abs(delta);
      }
      this.lastHeadingDeg = telemetry.headingDeg;
      if (Math.abs(telemetry.rollDeg) >= 12) {
        this.bankHoldSec += dt;
      }
    }

    const ev = this.mission.evaluationType;

    if (ev === 'training-maneuver') {
      if (this.departedRunway || telemetry.aglFt >= 25) {
        this.completedIds.add('m_obj_0');
      }
      if (this.climbedTarget) {
        this.completedIds.add('m_obj_1');
      }
      if (!telemetry.onGround && (this.bankHoldSec >= 0.6 || this.turnAccumDeg >= 24)) {
        this.completedIds.add('m_obj_2');
      }
    } else if (ev === 'takeoff-ops') {
      const doneSet = new Set(
        (ops?.takeoffSteps ?? []).filter((s) => s.done).map((s) => s.id)
      );
      if (doneSet.has('t3_taxi') || this.departedRunway) {
        this.completedIds.add('m_obj_0');
      }
      if (doneSet.has('t4_atc') && (doneSet.has('t5_align') || this.departedRunway)) {
        this.completedIds.add('m_obj_1');
      }
      if (doneSet.has('t8_liftoff') && this.climbedTarget) {
        this.completedIds.add('m_obj_2');
      }
    } else if (ev === 'landing-challenge') {
      const touchedDown = Boolean(ops?.landingEval);
      if (ops?.atcLandingCleared || touchedDown) {
        this.completedIds.add('m_obj_0');
      }
      if ((telemetry.gearDown && telemetry.flapsIndex >= 1) || touchedDown) {
        this.completedIds.add('m_obj_1');
      }
      if (
        touchedDown &&
        telemetry.onGround &&
        telemetry.groundSpeedKts <= 28 &&
        telemetry.flightTimeSec > 4
      ) {
        this.completedIds.add('m_obj_0');
        this.completedIds.add('m_obj_1');
        this.completedIds.add('m_obj_2');
      }
    } else {
      // route-flight (Amritsar->Delhi, Delhi->Mumbai, Mumbai->Goa, Delhi->Dubai, Dubai->London)
      const touchedDownAtDest = Boolean(ops?.landingEval);
      if (this.departedRunway || touchedDownAtDest) {
        this.completedIds.add('m_obj_0');
      }
      if (
        this.climbedTarget ||
        (ops && ops.distToArrivalThresholdNm <= 5.5) ||
        touchedDownAtDest
      ) {
        this.completedIds.add('m_obj_1');
      }
      if (
        this.departedRunway &&
        touchedDownAtDest &&
        telemetry.onGround &&
        telemetry.groundSpeedKts <= 30
      ) {
        this.completedIds.add('m_obj_0');
        this.completedIds.add('m_obj_1');
        this.completedIds.add('m_obj_2');
      }
    }
  }

  public getStatus(): LiveMissionStatus | undefined {
    if (!this.mission) return undefined;

    let firstPendingAssigned = false;
    const objectives: MissionObjectiveProgress[] = this.mission.objectives.map((label, idx) => {
      const id = `m_obj_${idx}`;
      const done = this.completedIds.has(id);
      const active = !done && !firstPendingAssigned;
      if (active) firstPendingAssigned = true;
      return { id, label, done, active };
    });

    const completed = objectives.every((o) => o.done);
    const emergencyActive = Boolean(this.mission.emergencyType) && !completed;

    return {
      missionId: this.mission.id,
      objectives,
      completed,
      emergencyActive,
      emergencyLabel:
        this.mission.emergencyType === 'engine-failure'
          ? 'PORT ENGINE FAILURE · MAX THRUST 48% · ASYMMETRIC YAW'
          : undefined,
    };
  }
}
