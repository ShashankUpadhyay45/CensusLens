"""MapReduce Job submission, monitoring, details, and retry routes."""
from typing import Any, Dict, Optional

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel

from ..auth import get_optional_user
from ..mapreduce_runner import OPERATIONS, execute_mapreduce_job, get_job_by_id, list_jobs

router = APIRouter(prefix="/api/jobs", tags=["MapReduce Jobs"])


class SubmitJobRequest(BaseModel):
    dataset_id: int
    operation: str
    job_name: Optional[str] = None
    parameters: Optional[Dict[str, Any]] = None


@router.get("/operations")
def get_operations():
    return {
        "operations": [
            {"id": k, **v} for k, v in OPERATIONS.items()
        ]
    }


@router.get("")
def get_jobs():
    return {"jobs": list_jobs()}


@router.post("", status_code=status.HTTP_201_CREATED)
def submit_job(
    payload: SubmitJobRequest,
    current_user: Optional[dict] = Depends(get_optional_user),
):
    params = payload.parameters or {}
    if "top_n" in params and params["top_n"] not in (None, ""):
        try:
            top_n_val = int(params["top_n"])
            if top_n_val < 1 or top_n_val > 1000:
                raise ValueError
        except (ValueError, TypeError):
            raise HTTPException(status_code=400, detail="Parameter 'top_n' must be an integer between 1 and 1000.")
    if "min_literacy" in params and params["min_literacy"] not in (None, ""):
        try:
            min_lit_val = float(params["min_literacy"])
            if min_lit_val < 0 or min_lit_val > 100:
                raise ValueError
        except (ValueError, TypeError):
            raise HTTPException(status_code=400, detail="Parameter 'min_literacy' must be between 0 and 100.")

    submitter = current_user["name"] if current_user else "Researcher"
    try:
        job = execute_mapreduce_job(
            dataset_id=payload.dataset_id,
            operation=payload.operation,
            job_name=payload.job_name,
            parameters=params,
            submitted_by=submitter,
        )
        return {"job": job}
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@router.get("/{job_id}")
def get_job_details(job_id: int):
    try:
        return {"job": get_job_by_id(job_id)}
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc))


@router.post("/{job_id}/retry")
def retry_job(
    job_id: int,
    current_user: Optional[dict] = Depends(get_optional_user),
):
    try:
        existing = get_job_by_id(job_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc))

    submitter = current_user["name"] if current_user else existing.get("submitted_by", "Researcher")
    job = execute_mapreduce_job(
        dataset_id=existing["dataset_id"],
        operation=existing["operation"],
        job_name=existing["name"],
        parameters=existing.get("parameters"),
        submitted_by=submitter,
        existing_job_id=job_id,
    )
    return {"job": job}
