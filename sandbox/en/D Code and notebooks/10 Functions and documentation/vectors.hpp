// Small helpers for vectors in space, for trying the function index and Doxygen usage cards in C++.
#pragma once

#include <cmath>

struct Vec3 {
    double x, y, z;
};

/**
 * @brief The dot product $\vec{a} \cdot \vec{b}$.
 * @param a The first vector.
 * @param b The second vector.
 * @return The dot product of the two vectors.
 */
inline double dot(const Vec3& a, const Vec3& b) {
    return a.x * b.x + a.y * b.y + a.z * b.z;
}

/**
 * @brief The cross product $\vec{a} \times \vec{b}$.
 * @param a The first vector.
 * @param b The second vector.
 * @return A vector at right angles to both, by the right-hand rule.
 */
inline Vec3 cross(const Vec3& a, const Vec3& b) {
    return {a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x};
}

/**
 * @brief The length $\lVert \vec{v} \rVert$ of a vector.
 * @param v The vector.
 * @return Its length, never negative.
 */
inline double norm(const Vec3& v) {
    return std::sqrt(dot(v, v));
}

/**
 * @brief The unit vector in the direction of a vector.
 * @param v The vector, not zero.
 * @return A vector of length 1 in the direction of v.
 * @throws Nothing; the zero vector gives NaN.
 */
inline Vec3 normalize(const Vec3& v) {
    const double n = norm(v);
    return {v.x / n, v.y / n, v.z / n};
}
