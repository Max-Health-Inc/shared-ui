import { describe, expect, it } from "bun:test"
import { bundleResources, conceptLabel, conceptName, extensionOf, extensionsOf, formatHumanName, formatHumanNames, humanNameText, isPractitionerReference, matchedResources, medicalRecordNumber, memberId, observationValue, parseFhirReference, parseFhirUser, referenceId, relativeReference } from "./fhir-helpers"

describe("humanNameText", () => {
  it("is undefined for no name or a name with nothing usable", () => {
    expect(humanNameText(undefined)).toBeUndefined()
    expect(humanNameText({})).toBeUndefined()
    expect(humanNameText({ given: [" "], family: "  ", text: "   " })).toBeUndefined()
  })

  it("prefers text, the form FHIR defines for display", () => {
    expect(humanNameText({ text: "Johnny S", family: "Smith", given: ["John"] })).toBe("Johnny S")
  })

  it("composes prefix, given, family and suffix in order", () => {
    expect(humanNameText({ prefix: ["Prof.", "Dr."], given: ["Anna", "Maria"], family: "Müller", suffix: ["PhD"] })).toBe(
      "Prof. Dr. Anna Maria Müller PhD",
    )
  })

  it("skips blank parts instead of leaving double spaces", () => {
    expect(humanNameText({ given: ["", "Baby"], family: " Smith " })).toBe("Baby Smith")
  })
})

describe("formatHumanNames", () => {
  it("is undefined for no names", () => {
    expect(formatHumanNames(undefined)).toBeUndefined()
    expect(formatHumanNames([])).toBeUndefined()
  })

  it("prefers the official name over the first", () => {
    expect(
      formatHumanNames([
        { use: "nickname", given: ["Johnny"] },
        { use: "official", given: ["John"], family: "Smith" },
      ]),
    ).toBe("John Smith")
  })

  it("falls back to the first name without an official one", () => {
    expect(formatHumanNames([{ family: "Primary", given: ["First"] }, { family: "Maiden" }])).toBe("First Primary")
  })
})

describe("formatHumanName", () => {
  it("returns 'Unknown' when nothing formats", () => {
    expect(formatHumanName(undefined)).toBe("Unknown")
    expect(formatHumanName([])).toBe("Unknown")
    expect(formatHumanName([{ use: "official" }])).toBe("Unknown")
    expect(formatHumanName([{ text: "" }])).toBe("Unknown")
  })

  it("formats the display name of the list", () => {
    expect(formatHumanName([{ family: "Müller-Lüdenscheidt", given: ["Öztürk"], suffix: ["Jr."] }])).toBe(
      "Öztürk Müller-Lüdenscheidt Jr.",
    )
  })
})

describe("conceptName", () => {
  const coded = { coding: [{ system: "http://snomed.info/sct", code: "38341003", display: "Hypertensive disorder" }] }

  it("prefers the text a person gave the concept over the coded display", () => {
    expect(conceptName({ ...coded, text: "High blood pressure" })).toBe("High blood pressure")
  })

  it("falls back to the first coding's display", () => {
    expect(conceptName(coded)).toBe("Hypertensive disorder")
    expect(conceptName({ ...coded, text: "  " })).toBe("Hypertensive disorder")
  })

  it("takes the first coding that has a display, as Blue Button v3 puts it on the second", () => {
    expect(conceptName({ coding: [{ system: "https://bluebutton.cms.gov/resources/codesystem/eob-type", code: "CARRIER" }, { code: "professional", display: "Professional" }] })).toBe("Professional")
  })

  it("is undefined for a concept with no name, or for no concept", () => {
    expect(conceptName({ coding: [{ code: "38341003" }] })).toBeUndefined()
    expect(conceptName({ coding: "not a list", text: 7 })).toBeUndefined()
    expect(conceptName(undefined)).toBeUndefined()
    expect(conceptName("Hypertension")).toBeUndefined()
  })
})

describe("conceptLabel", () => {
  it("names the concept like conceptName", () => {
    expect(conceptLabel({ text: "Hives", coding: [{ code: "126485001", display: "Urticaria" }] })).toBe("Hives")
  })

  it("falls back to the bare code when the concept has no name", () => {
    expect(conceptLabel({ coding: [{ system: "http://loinc.org", code: "8867-4" }] })).toBe("8867-4")
  })

  it("is undefined when there is nothing to show", () => {
    expect(conceptLabel({ coding: [] })).toBeUndefined()
    expect(conceptLabel(null)).toBeUndefined()
  })
})

describe("medicalRecordNumber", () => {
  const typed = (code: string, value: string, use?: string) => ({
    use,
    type: { coding: [{ system: "http://terminology.hl7.org/CodeSystem/v2-0203", code }] },
    value,
  })

  it("reads the identifier typed MR, wherever it sits in the list", () => {
    const identifiers = [
      { system: "https://github.com/synthetichealth/synthea", value: "8c5f1e7a-uuid" },
      typed("SS", "999-12-3456"),
      typed("MR", "MRN-4711"),
    ]
    expect(medicalRecordNumber(identifiers)).toBe("MRN-4711")
  })

  it("never shows another identifier as the MRN", () => {
    expect(medicalRecordNumber([typed("SS", "999-12-3456"), { system: "urn:party-id", value: "42" }])).toBeUndefined()
    expect(medicalRecordNumber(undefined)).toBeUndefined()
  })

  it("skips a retired MRN for the current one", () => {
    expect(medicalRecordNumber([typed("MR", "OLD-1", "old"), typed("MR", "NEW-2")])).toBe("NEW-2")
  })

  it("ignores an MR code from another code system", () => {
    expect(medicalRecordNumber([{ type: { coding: [{ system: "urn:local", code: "MR" }] }, value: "x" }])).toBeUndefined()
  })
})

describe("memberId", () => {
  const v20203 = "http://terminology.hl7.org/CodeSystem/v2-0203"

  it("reads the MB-typed identifier of a CARIN Blue Button Coverage, not the first one", () => {
    const coverage = {
      resourceType: "Coverage",
      status: "active",
      identifier: [
        { system: "https://bluebutton.cms.gov/resources/identifier/coverage-id", value: "part-a-99999999999" },
        {
          type: { coding: [{ system: v20203, code: "MB", display: "Member Number" }] },
          system: "https://bluebutton.cms.gov/resources/variables/bene_id",
          value: "1S00E00AA00",
        },
      ],
      subscriberId: "SUB-1",
    }
    expect(memberId(coverage)).toBe("1S00E00AA00")
  })

  it("falls back to subscriberId when no identifier is typed MB", () => {
    const coverage = {
      resourceType: "Coverage",
      identifier: [{ system: "urn:oid:2.16.840.1.113883.3.1234", value: "POLICY-42" }],
      subscriberId: "W123456789",
    }
    expect(memberId(coverage)).toBe("W123456789")
  })

  it("falls back to the first current identifier when there is neither", () => {
    const coverage = {
      identifier: [
        { use: "old", value: "RETIRED-1" },
        { system: "urn:payer:member", value: "M-77" },
      ],
    }
    expect(memberId(coverage)).toBe("M-77")
  })

  it("skips a retired MB identifier and ignores blank values", () => {
    const coverage = {
      identifier: [
        { use: "old", type: { coding: [{ system: v20203, code: "MB" }] }, value: "OLD-MB" },
        { type: { coding: [{ system: v20203, code: "MB" }] }, value: "  " },
      ],
      subscriberId: "SUB-9",
    }
    expect(memberId(coverage)).toBe("SUB-9")
  })

  it("is undefined for a Coverage that carries no id at all", () => {
    expect(memberId({})).toBeUndefined()
    expect(memberId({ identifier: [], subscriberId: "" })).toBeUndefined()
  })
})

describe("parseFhirReference", () => {
  it("reads relative and absolute references", () => {
    expect(parseFhirReference("Patient/123")).toEqual({ resourceType: "Patient", id: "123" })
    expect(parseFhirReference("https://fhir.example.org/r4/Practitioner/abc-1.2")).toEqual({ resourceType: "Practitioner", id: "abc-1.2" })
  })

  it("drops a version suffix, surrounding whitespace and trailing slashes", () => {
    expect(parseFhirReference("Observation/o1/_history/3")).toEqual({ resourceType: "Observation", id: "o1" })
    expect(parseFhirReference(" https://fhir.example.org/Person/p9/ ")).toEqual({ resourceType: "Person", id: "p9" })
  })

  it("is null for anything that is not a literal reference", () => {
    for (const value of [undefined, "", "123", "#contained", "patient/1", "Patient/", "Patient/a b", `Patient/${"x".repeat(65)}`, "urn:uuid:1234"]) {
      expect(parseFhirReference(value)).toBeNull()
    }
  })
})

describe("relativeReference", () => {
  it("rewrites relative, absolute and versioned references as Type/id", () => {
    expect(relativeReference("Patient/123")).toBe("Patient/123")
    expect(relativeReference("https://fhir.example.org/r4/Coverage/c-1")).toBe("Coverage/c-1")
    expect(relativeReference("Observation/o1/_history/3")).toBe("Observation/o1")
    expect(relativeReference(" https://fhir.example.org/Person/p9/_history/2/ ")).toBe("Person/p9")
  })

  it("is null for anything that is not a literal reference", () => {
    for (const value of [undefined, "", "#contained", "urn:uuid:1234", "patient/1", "Patient/a b"]) {
      expect(relativeReference(value)).toBeNull()
    }
  })
})

describe("referenceId", () => {
  it("is the id only when the reference names the given type", () => {
    expect(referenceId("Patient/1", "Patient")).toBe("1")
    expect(referenceId("Practitioner/1", "Patient")).toBeNull()
    expect(referenceId(undefined, "Patient")).toBeNull()
  })
})

describe("isPractitionerReference", () => {
  it("is true for a Practitioner or PractitionerRole, relative or absolute", () => {
    expect(isPractitionerReference("Practitioner/45")).toBe(true)
    expect(isPractitionerReference("https://fhir.example.org/Practitioner/45")).toBe(true)
    expect(isPractitionerReference("PractitionerRole/r1")).toBe(true)
  })

  it("is false for patients, people and missing claims", () => {
    expect(isPractitionerReference("Patient/1")).toBe(false)
    expect(isPractitionerReference("https://fhir.example.org/Person/1")).toBe(false)
    expect(isPractitionerReference(undefined)).toBe(false)
  })
})

describe("parseFhirUser", () => {
  it("classifies each fhirUser type with its id and relative reference", () => {
    expect(parseFhirUser("Patient/123")).toEqual({ role: "patient", resourceType: "Patient", id: "123", reference: "Patient/123" })
    expect(parseFhirUser("https://fhir.example.org/fhir/Practitioner/45")).toEqual({
      role: "practitioner", resourceType: "Practitioner", id: "45", reference: "Practitioner/45",
    })
    expect(parseFhirUser("PractitionerRole/7")).toEqual({
      role: "practitioner", resourceType: "PractitionerRole", id: "7", reference: "PractitionerRole/7",
    })
    expect(parseFhirUser("RelatedPerson/9").role).toBe("related-person")
    expect(parseFhirUser("https://fhir.example.org/Person/p1")).toEqual({ role: "person", resourceType: "Person", id: "p1", reference: "Person/p1" })
  })

  it("drops a version suffix from the reference", () => {
    expect(parseFhirUser("Patient/123/_history/2").reference).toBe("Patient/123")
  })

  it("is unknown for a missing or malformed claim, keeping the id of an unsupported type", () => {
    expect(parseFhirUser(undefined)).toEqual({ role: "unknown" })
    expect(parseFhirUser("bogus")).toEqual({ role: "unknown" })
    expect(parseFhirUser("Device/x")).toEqual({ role: "unknown", resourceType: "Device", id: "x", reference: "Device/x" })
  })
})

describe("extensionOf / extensionsOf", () => {
  const race = "http://hl7.org/fhir/us/core/StructureDefinition/us-core-race"
  const extensions = [
    { url: race, valueString: "first" },
    { url: "other", valueString: "skip" },
    { url: race, valueString: "second" },
  ]

  it("finds the first extension with the url and keeps its type", () => {
    expect(extensionOf(extensions, race)?.valueString).toBe("first")
    expect(extensionOf(extensions, "missing")).toBeUndefined()
    expect(extensionOf(undefined, race)).toBeUndefined()
  })

  it("lists every extension with the url in order", () => {
    expect(extensionsOf(extensions, race).map((extension) => extension.valueString)).toEqual(["first", "second"])
    expect(extensionsOf(undefined, race)).toEqual([])
  })
})

describe("bundleResources / matchedResources", () => {
  const page = {
    entry: [
      { resource: { id: "p1" }, search: { mode: "match" } },
      { resource: { id: "org" }, search: { mode: "include" } },
      { search: { mode: "match" } },
      { resource: { id: "p2" } },
      { resource: { id: "oo" }, search: { mode: "outcome" } },
    ],
  }

  it("keeps every present resource", () => {
    expect(bundleResources(page).map((r) => r.id)).toEqual(["p1", "org", "p2", "oo"])
    expect(bundleResources({})).toEqual([])
  })

  it("keeps only the matches, treating an entry without a mode as one", () => {
    expect(matchedResources(page).map((r) => r.id)).toEqual(["p1", "p2"])
  })
})

describe("observationValue", () => {
  const loinc = (code: string, text?: string) => ({ coding: [{ system: "http://loinc.org", code }], ...(text ? { text } : {}) })
  const pressure = (value: number) => ({ value, unit: "mm[Hg]" })

  it("reads a quantity with its unit, comparator and a value of zero", () => {
    expect(observationValue({ valueQuantity: { value: 5.4, unit: "%" } })).toBe("5.4 %")
    expect(observationValue({ valueQuantity: { value: 0.1, comparator: "<", code: "mg/dL" } })).toBe("<0.1 mg/dL")
    expect(observationValue({ valueQuantity: { value: 0 } })).toBe("0")
  })

  it("writes UCUM units the way people read them", () => {
    expect(observationValue({ valueQuantity: { value: 98.6, unit: "[degF]" } })).toBe("98.6 °F")
    expect(observationValue({ valueQuantity: { value: 37, code: "Cel" } })).toBe("37 °C")
  })

  it("reads the other value types", () => {
    expect(observationValue({ valueString: "Not detected" })).toBe("Not detected")
    expect(observationValue({ valueCodeableConcept: { text: "Never smoker" } })).toBe("Never smoker")
    expect(observationValue({ valueBoolean: false })).toBe("false")
    expect(observationValue({ valueInteger: 3 })).toBe("3")
    expect(observationValue({ valueRange: { low: { value: 1 }, high: { value: 5, unit: "mg" } } })).toBe("1 – 5 mg")
    expect(observationValue({ valueRatio: { numerator: { value: 1 }, denominator: { value: 128 } } })).toBe("1:128")
  })

  it("puts systolic before diastolic whatever order they came in", () => {
    const component = [
      { code: loinc("8462-4"), valueQuantity: pressure(80) },
      { code: loinc("8480-6"), valueQuantity: pressure(120) },
    ]
    expect(observationValue({ component })).toBe("120/80 mmHg")
  })

  it("labels the parts of anything that is not a blood pressure", () => {
    const component = [
      { code: loinc("9269-2", "Total"), valueInteger: 15 },
      { code: loinc("9268-4", "Motor"), valueInteger: 6 },
      { code: loinc("9270-0", "Verbal") },
    ]
    expect(observationValue({ component })).toBe("Total 15 · Motor 6")
    expect(observationValue({ component: [{ code: loinc("8480-6", "Systolic"), valueQuantity: pressure(120) }] })).toBe("Systolic 120 mmHg")
  })

  it("is undefined when nothing was measured", () => {
    expect(observationValue(undefined)).toBeUndefined()
    expect(observationValue({ valueQuantity: { unit: "kg" }, valueString: " ", component: [] })).toBeUndefined()
  })
})
