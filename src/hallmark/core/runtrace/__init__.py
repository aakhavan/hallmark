"""Shared run tracing for the console (batch4.md sections 34-35).

Build and ask import this package. It imports neither of them, and neither
imports the other.
"""

from hallmark.core.runtrace.fold import fold
from hallmark.core.runtrace.log import RunLog, bind_run, traced
from hallmark.core.runtrace.registry import NodeSpec, topology

__all__ = ["NodeSpec", "RunLog", "bind_run", "fold", "topology", "traced"]
