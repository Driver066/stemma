From Newton's second law \eqref{eq:newton} and the definition of work \eqref{eq:work} follows the work–energy theorem \eqref{eq:energy}.

$$
F = ma \label{eq:newton}
$$

This formula has no `\label`, so it has no number:

$$
v = v_0 + at
$$

$$
W = \int_{x_1}^{x_2} F\,dx \label{eq:work}
$$

`align` numbers each row; the row with `\notag` has none, and the row with `\tag` its own text:

$$
\begin{align}
W &= \int_{x_1}^{x_2} m\frac{dv}{dt}\,dx \notag \\
  &= \int_{v_1}^{v_2} m v\,dv \label{eq:middle} \\
  &= \tfrac{1}{2} m v_2^2 - \tfrac{1}{2} m v_1^2 \tag{★} \label{eq:energy}
\end{align}
$$

The step in the middle is equation \ref{eq:middle}.

Write a reference here:
