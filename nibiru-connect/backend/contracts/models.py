"""Contract data recorded by the organization for human review."""
from datetime import date
from decimal import Decimal
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator

Label = Annotated[str, Field(min_length=1, max_length=120)]
Reference = Annotated[str, Field(min_length=1, max_length=300)]
Quantity = Annotated[Decimal, Field(gt=0, le=1_000_000, decimal_places=2)]


class ContractModel(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class Evidence(ContractModel):
    description: Label
    reference: Reference
    quantity: Quantity


class Obligation(ContractModel):
    description: Annotated[str, Field(min_length=1, max_length=1000)]
    dueDate: date | None = None
    quantity: Quantity
    unit: Annotated[str, Field(min_length=1, max_length=40)]
    evidence: list[Evidence] = Field(default_factory=list, max_length=20)

    @model_validator(mode="after")
    def distinct_references(self):
        if len({item.reference for item in self.evidence}) != len(self.evidence):
            raise ValueError("Referințele dovezilor trebuie să fie distincte în aceeași obligație.")
        return self

    def reported(self) -> dict:
        verified = sum((item.quantity for item in self.evidence), start=Decimal(0))
        return {
            **self.model_dump(mode="json"),
            "verified": format(verified, "f"),
            "unverified": format(max(Decimal(0), self.quantity - verified), "f"),
        }


class Rights(ContractModel):
    holder: Label
    document: Reference
    uses: Reference
    territory: Label
    startDate: date
    endDate: date

    @model_validator(mode="after")
    def ordered_period(self):
        if self.endDate < self.startDate:
            raise ValueError("Perioada drepturilor este invalidă.")
        return self


class ContractData(ContractModel):
    status: Literal["requested", "in_review", "archived"] = "requested"
    responsible: Label | None = None
    dueDate: date | None = None
    agreementType: Label | None = None
    obligations: list[Obligation] = Field(default_factory=list, max_length=20)
    rights: list[Rights] = Field(default_factory=list, max_length=20)


class ContractRequest(ContractModel):
    ownerToken: str = Field(pattern=r"^[A-Za-z0-9_-]{43}$")


class ContractUpdate(ContractModel):
    baseVersion: Annotated[int, Field(strict=True, ge=1)]
    data: ContractData
